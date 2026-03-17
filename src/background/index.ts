import { executeViewportOperation, type ViewportOperation } from '../content/viewportDom';
import { RULE_ID_BASE } from '../shared/constants';
import { getHostnameFromUrl, isSupportedUrl, normalizeHostname } from '../shared/domain';
import type { RuntimeError, RuntimeRequest, RuntimeResponse } from '../shared/messages';
import { readStorageState, writeStorageState } from '../shared/storage';
import type { PageContext, StoredUaProfile, UaProfileInput } from '../shared/types';
import { getDomainRuleId, getTabRuleId } from '../shared/rules';
import { profileFromUserAgent, resolveUaProfileInput } from '../shared/ua';

const HTTP_URL_REGEX = '^https?://';
const DOMAIN_RULE_ID_MAX = RULE_ID_BASE.domain + 1_000_000;
const UA_RULE_RESOURCE_TYPES: `${chrome.declarativeNetRequest.ResourceType}`[] = [
  'main_frame',
  'sub_frame',
  'xmlhttprequest',
  'script',
  'stylesheet',
  'image',
  'font',
  'media',
  'other',
];

class ExtensionError extends Error {
  constructor(
    public readonly code: RuntimeError['code'],
    message: string,
  ) {
    super(message);
    this.name = 'ExtensionError';
  }
}

chrome.runtime.onInstalled.addListener(() => {
  void syncDomainRulesFromStorage();
});

chrome.runtime.onStartup.addListener(() => {
  void syncDomainRulesFromStorage();
});

chrome.tabs.onRemoved.addListener((tabId) => {
  void chrome.declarativeNetRequest.updateSessionRules({
    removeRuleIds: [getTabRuleId(tabId)],
  });
});

chrome.runtime.onMessage.addListener((request: RuntimeRequest, _sender, sendResponse) => {
  void handleRuntimeRequest(request).then(sendResponse);
  return true;
});

async function handleRuntimeRequest(request: RuntimeRequest): Promise<RuntimeResponse> {
  try {
    switch (request.type) {
      case 'GET_PAGE_CONTEXT':
        return await handleGetPageContext();
      case 'INSPECT_VIEWPORT':
        return await handleViewportMessage('inspect');
      case 'APPLY_VIEWPORT':
        return await handleViewportMessage('apply', request.payload.content);
      case 'DELETE_VIEWPORT':
        return await handleViewportMessage('delete');
      case 'APPLY_UA':
        return await handleApplyUa(request.payload.scope, request.payload.profile);
      case 'RESET_UA':
        return await handleResetUa(request.payload.scope);
      case 'RESET_ALL':
        return await handleResetAll();
      default:
        return createErrorResponse('RESET_ALL', {
          code: 'UNKNOWN',
          message: 'Unknown request type.',
        });
    }
  } catch (error) {
    return createErrorResponse(request.type, normalizeError(error));
  }
}

async function handleGetPageContext(): Promise<RuntimeResponse> {
  const tab = await getCurrentTab();
  const page = createPageContext(tab);

  return {
    success: true,
    type: 'GET_PAGE_CONTEXT',
    payload: {
      page,
      domainProfile: page.supported ? await getStoredDomainProfile(page.hostname) : null,
      tabProfile: await getSessionTabProfile(page.tabId),
    },
  };
}

async function handleViewportMessage(
  mode: ViewportOperation['mode'],
  content?: string,
): Promise<RuntimeResponse> {
  const tab = await getCurrentTab();
  const page = createPageContext(tab);

  if (!page.supported) {
    return createErrorResponse(
      mode === 'inspect'
        ? 'INSPECT_VIEWPORT'
        : mode === 'apply'
          ? 'APPLY_VIEWPORT'
          : 'DELETE_VIEWPORT',
      {
        code: 'UNSUPPORTED_URL',
        message: 'Viewport changes are only available on http and https pages.',
      },
    );
  }

  const response = await executeViewportForTab(tab.id, mode, content);

  if (mode === 'inspect') {
    return {
      success: true,
      type: 'INSPECT_VIEWPORT',
      payload: {
        inspection: response.inspection,
      },
    };
  }

  if (mode === 'apply') {
    return {
      success: true,
      type: 'APPLY_VIEWPORT',
      payload: response,
    };
  }

  return {
    success: true,
    type: 'DELETE_VIEWPORT',
    payload: response,
  };
}

async function handleApplyUa(
  scope: 'tab' | 'domain',
  profileInput: UaProfileInput,
): Promise<RuntimeResponse> {
  const tab = await getCurrentTab();
  const page = createPageContext(tab);
  const resolvedProfile = resolveUaProfileInput(profileInput);

  if (scope === 'domain' && !page.supported) {
    return createErrorResponse('APPLY_UA', {
      code: 'UNSUPPORTED_URL',
      message: 'Domain-scoped User-Agent overrides are only available on http and https pages.',
    });
  }

  if (scope === 'tab') {
    await applyTabUaRule(
      page.tabId,
      resolvedProfile.kind === 'override' ? resolvedProfile.profile : null,
    );
  } else {
    await applyDomainUaRule(
      page.hostname,
      resolvedProfile.kind === 'override' ? resolvedProfile.profile : null,
    );
  }

  return {
    success: true,
    type: 'APPLY_UA',
    payload: {
      profile: resolvedProfile.kind === 'override' ? resolvedProfile.profile : null,
      reloadRequired: true,
    },
  };
}

async function handleResetUa(scope: 'tab' | 'domain'): Promise<RuntimeResponse> {
  const tab = await getCurrentTab();
  const page = createPageContext(tab);

  if (scope === 'tab') {
    await applyTabUaRule(page.tabId, null);
  } else {
    if (!page.supported) {
      return createErrorResponse('RESET_UA', {
        code: 'UNSUPPORTED_URL',
        message: 'Domain-scoped User-Agent overrides are only available on http and https pages.',
      });
    }

    await applyDomainUaRule(page.hostname, null);
  }

  return {
    success: true,
    type: 'RESET_UA',
    payload: {
      scope,
      reloadRequired: true,
    },
  };
}

async function handleResetAll(): Promise<RuntimeResponse> {
  const tab = await getCurrentTab();
  const page = createPageContext(tab);

  await applyTabUaRule(page.tabId, null);

  if (page.supported) {
    await applyDomainUaRule(page.hostname, null);
    await executeViewportForTab(page.tabId, 'delete');
  }

  return {
    success: true,
    type: 'RESET_ALL',
    payload: {
      reloadRequired: true,
    },
  };
}

async function getCurrentTab(): Promise<chrome.tabs.Tab & { id: number; url: string }> {
  const [tab] = await chrome.tabs.query({
    active: true,
    currentWindow: true,
  });

  if (!tab?.id || !tab.url) {
    throw new ExtensionError('INVALID_TAB', 'Could not determine the active tab.');
  }

  return tab as chrome.tabs.Tab & { id: number; url: string };
}

function createPageContext(tab: { id: number; url: string }): PageContext {
  const hostname = getHostnameFromUrl(tab.url) ?? '';

  return {
    tabId: tab.id,
    url: tab.url,
    hostname,
    supported: isSupportedUrl(tab.url),
  };
}

async function executeViewportForTab(
  tabId: number,
  mode: ViewportOperation['mode'],
  content?: string,
) {
  const operation: ViewportOperation =
    mode === 'apply'
      ? { mode, content: content ?? '' }
      : {
          mode,
        };

  const [executionResult] = await chrome.scripting.executeScript({
    args: [operation],
    func: executeViewportOperation,
    target: {
      tabId,
    },
    world: 'MAIN',
  });

  if (!executionResult?.result) {
    throw new ExtensionError(
      'VIEWPORT_OPERATION_FAILED',
      'No result was returned from the viewport operation.',
    );
  }

  return executionResult.result;
}

async function syncDomainRulesFromStorage(): Promise<void> {
  const state = await readStorageState();
  const storedEntries = Object.entries(state.domainUaProfiles);
  const currentRules = await chrome.declarativeNetRequest.getDynamicRules();
  const managedRuleIds = currentRules
    .map((rule) => rule.id)
    .filter((id) => id >= RULE_ID_BASE.domain && id < DOMAIN_RULE_ID_MAX);

  await chrome.declarativeNetRequest.updateDynamicRules({
    addRules: storedEntries.map(([hostname, profile]) => createDomainUaRule(hostname, profile)),
    removeRuleIds: managedRuleIds,
  });
}

async function getStoredDomainProfile(hostname: string): Promise<StoredUaProfile | null> {
  const state = await readStorageState();
  return state.domainUaProfiles[normalizeHostname(hostname)] ?? null;
}

async function getSessionTabProfile(tabId: number): Promise<StoredUaProfile | null> {
  const rules = await chrome.declarativeNetRequest.getSessionRules();
  const rule = rules.find((item) => item.id === getTabRuleId(tabId));
  const userAgentHeader = rule?.action.requestHeaders?.find(
    (header) => header.header.toLowerCase() === 'user-agent',
  );

  if (userAgentHeader?.operation !== 'set' || typeof userAgentHeader.value !== 'string') {
    return null;
  }

  return profileFromUserAgent(userAgentHeader.value);
}

async function applyTabUaRule(tabId: number, profile: StoredUaProfile | null): Promise<void> {
  const ruleId = getTabRuleId(tabId);
  const addRules = profile ? [createTabUaRule(tabId, profile)] : [];

  await chrome.declarativeNetRequest.updateSessionRules({
    addRules,
    removeRuleIds: [ruleId],
  });
}

async function applyDomainUaRule(hostname: string, profile: StoredUaProfile | null): Promise<void> {
  const normalizedHostname = normalizeHostname(hostname);
  const ruleId = getDomainRuleId(normalizedHostname);
  const state = await readStorageState();

  if (profile) {
    state.domainUaProfiles[normalizedHostname] = profile;
  } else {
    delete state.domainUaProfiles[normalizedHostname];
  }

  await chrome.declarativeNetRequest.updateDynamicRules({
    addRules: profile ? [createDomainUaRule(normalizedHostname, profile)] : [],
    removeRuleIds: [ruleId],
  });

  await writeStorageState(state);
}

function createTabUaRule(
  tabId: number,
  profile: StoredUaProfile,
): chrome.declarativeNetRequest.Rule {
  return {
    id: getTabRuleId(tabId),
    action: createUaHeaderAction(profile.userAgent),
    condition: {
      regexFilter: HTTP_URL_REGEX,
      resourceTypes: UA_RULE_RESOURCE_TYPES,
      tabIds: [tabId],
    },
  };
}

function createDomainUaRule(
  hostname: string,
  profile: StoredUaProfile,
): chrome.declarativeNetRequest.Rule {
  return {
    id: getDomainRuleId(hostname),
    action: createUaHeaderAction(profile.userAgent),
    condition: {
      regexFilter: createHostnameRegex(hostname),
      resourceTypes: UA_RULE_RESOURCE_TYPES,
    },
  };
}

function createUaHeaderAction(userAgent: string): chrome.declarativeNetRequest.RuleAction {
  return {
    type: 'modifyHeaders',
    requestHeaders: [
      {
        header: 'user-agent',
        operation: 'set',
        value: userAgent,
      },
    ],
  };
}

function createHostnameRegex(hostname: string): string {
  const escapedHostname = hostname.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return `^https?:\\/\\/${escapedHostname}(?::\\d+)?(?:\\/|$)`;
}

function normalizeError(error: unknown): RuntimeError {
  if (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    'message' in error &&
    typeof error.code === 'string' &&
    typeof error.message === 'string'
  ) {
    return {
      code: error.code as RuntimeError['code'],
      message: error.message,
    };
  }

  if (error instanceof Error) {
    return {
      code: error instanceof ExtensionError ? error.code : 'UNKNOWN',
      message: error.message,
    };
  }

  return {
    code: 'UNKNOWN',
    message: 'An unknown error occurred.',
  };
}

function createErrorResponse<TType extends RuntimeRequest['type']>(
  type: TType,
  error: RuntimeError,
): Extract<RuntimeResponse, { type: TType; success: false }> {
  return {
    success: false,
    type,
    error,
  } as Extract<RuntimeResponse, { type: TType; success: false }>;
}
