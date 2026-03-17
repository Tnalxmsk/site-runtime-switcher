import { UA_PRESET_ORDER, UA_PRESETS } from '../shared/constants';
import type { RuntimeRequest, RuntimeResponse } from '../shared/messages';
import type {
  PageContext,
  StoredUaProfile,
  UaPresetId,
  UaScope,
  ViewportInspection,
} from '../shared/types';
import { getPresetLabel, isBuiltInPresetId } from '../shared/ua';

const DEFAULT_INITIAL_SCALE = '1';

type PopupState = {
  page: PageContext | null;
  domainProfile: StoredUaProfile | null;
  tabProfile: StoredUaProfile | null;
  viewportInspection: ViewportInspection | null;
  selectedScope: UaScope;
  selectedPreset: UaPresetId;
  customUaValue: string;
  viewportScaleInput: string;
  loading: boolean;
  status: {
    tone: 'info' | 'success' | 'error';
    text: string;
  } | null;
};

const state: PopupState = {
  page: null,
  domainProfile: null,
  tabProfile: null,
  viewportInspection: null,
  selectedScope: 'tab',
  selectedPreset: 'default',
  customUaValue: '',
  viewportScaleInput: DEFAULT_INITIAL_SCALE,
  loading: true,
  status: null,
};

const elements = {
  hostname: getElement<HTMLSpanElement>('hostname'),
  pageNote: getElement<HTMLParagraphElement>('page-note'),
  viewportStatus: getElement<HTMLDivElement>('viewport-status'),
  viewportDetails: getElement<HTMLParagraphElement>('viewport-details'),
  viewportInput: getElement<HTMLTextAreaElement>('viewport-input'),
  viewportApply: getElement<HTMLButtonElement>('viewport-apply'),
  viewportDelete: getElement<HTMLButtonElement>('viewport-delete'),
  viewportRefresh: getElement<HTMLButtonElement>('viewport-refresh'),
  uaSelect: getElement<HTMLSelectElement>('ua-preset'),
  uaCustomWrap: getElement<HTMLDivElement>('ua-custom-wrap'),
  uaCustomInput: getElement<HTMLTextAreaElement>('ua-custom'),
  scopeTab: getElement<HTMLInputElement>('scope-tab'),
  scopeDomain: getElement<HTMLInputElement>('scope-domain'),
  scopeInfo: getElement<HTMLParagraphElement>('scope-info'),
  activeTabUa: getElement<HTMLParagraphElement>('active-tab-ua'),
  activeDomainUa: getElement<HTMLParagraphElement>('active-domain-ua'),
  uaApply: getElement<HTMLButtonElement>('ua-apply'),
  uaReset: getElement<HTMLButtonElement>('ua-reset'),
  resetAll: getElement<HTMLButtonElement>('reset-all'),
  status: getElement<HTMLDivElement>('status'),
};

void initialize();

async function initialize(): Promise<void> {
  bindEvents();
  populateUaPresetOptions();
  render();
  await refreshAll();
}

function bindEvents(): void {
  elements.viewportInput.addEventListener('input', () => {
    state.viewportScaleInput = elements.viewportInput.value;
  });

  elements.uaSelect.addEventListener('change', () => {
    state.selectedPreset = elements.uaSelect.value as UaPresetId;
    render();
  });

  elements.uaCustomInput.addEventListener('input', () => {
    state.customUaValue = elements.uaCustomInput.value;
  });

  elements.scopeTab.addEventListener('change', () => updateScope('tab'));
  elements.scopeDomain.addEventListener('change', () => updateScope('domain'));

  elements.viewportRefresh.addEventListener('click', () => {
    void withStatus('info', 'viewport 상태를 다시 읽는 중...', async () => {
      await refreshViewport();
      setStatus('success', 'viewport 상태를 새로 읽었습니다.');
    });
  });

  elements.viewportApply.addEventListener('click', () => {
    void withStatus('info', 'initial-scale 값을 적용하는 중...', async () => {
      const response = await sendMessage({
        type: 'APPLY_VIEWPORT',
        payload: {
          content: buildInitialScaleContent(state.viewportScaleInput),
        },
      });

      if (!response.success) {
        throw new Error(response.error.message);
      }

      state.viewportInspection = response.payload.inspection;
      state.viewportScaleInput = extractInitialScale(response.payload.inspection.content);
      setStatus('success', 'viewport content를 initial-scale 단일 값 형태로 적용했습니다.');
      render();
    });
  });

  elements.viewportDelete.addEventListener('click', () => {
    void withStatus('info', 'viewport 태그를 삭제하는 중...', async () => {
      const response = await sendMessage({
        type: 'DELETE_VIEWPORT',
      });

      if (!response.success) {
        throw new Error(response.error.message);
      }

      state.viewportInspection = response.payload.inspection;
      state.viewportScaleInput = DEFAULT_INITIAL_SCALE;
      setStatus('success', '현재 페이지의 viewport 태그를 삭제했습니다.');
      render();
    });
  });

  elements.uaApply.addEventListener('click', () => {
    void withStatus('info', 'User-Agent 규칙을 적용하는 중...', async () => {
      const response = await sendMessage({
        type: 'APPLY_UA',
        payload: {
          scope: state.selectedScope,
          profile: {
            preset: state.selectedPreset,
            customValue: state.customUaValue,
          },
        },
      });

      if (!response.success) {
        throw new Error(response.error.message);
      }

      await refreshContext();
      setStatus(
        'success',
        'User-Agent 규칙을 업데이트했습니다. 정확한 확인을 위해 페이지를 새로고침하거나 다시 이동해 주세요.',
      );
    });
  });

  elements.uaReset.addEventListener('click', () => {
    void withStatus('info', 'User-Agent 규칙을 초기화하는 중...', async () => {
      const response = await sendMessage({
        type: 'RESET_UA',
        payload: {
          scope: state.selectedScope,
        },
      });

      if (!response.success) {
        throw new Error(response.error.message);
      }

      await refreshContext();
      setStatus(
        'success',
        `${state.selectedScope === 'tab' ? '현재 탭' : '현재 도메인'} User-Agent를 기본값으로 되돌렸습니다.`,
      );
    });
  });

  elements.resetAll.addEventListener('click', () => {
    void withStatus('info', '현재 컨텍스트를 초기화하는 중...', async () => {
      const response = await sendMessage({
        type: 'RESET_ALL',
      });

      if (!response.success) {
        throw new Error(response.error.message);
      }

      await refreshAll();
      setStatus('success', '현재 컨텍스트의 viewport와 User-Agent 설정을 초기화했습니다.');
    });
  });
}

function populateUaPresetOptions(): void {
  const options = UA_PRESET_ORDER.map((preset) => {
    const option = document.createElement('option');
    option.value = preset;
    option.textContent = preset === 'custom' ? '사용자 지정' : UA_PRESETS[preset].label;
    return option;
  });

  elements.uaSelect.replaceChildren(...options);
}

async function refreshAll(): Promise<void> {
  state.loading = true;
  render();

  try {
    await refreshContext();
    await refreshViewport();
    setStatus('info', '준비되었습니다.');
  } catch (error) {
    setStatus(
      'error',
      error instanceof Error ? error.message : '팝업을 초기화하는 중 문제가 발생했습니다.',
    );
  } finally {
    state.loading = false;
    render();
  }
}

async function refreshContext(): Promise<void> {
  const response = await sendMessage({
    type: 'GET_PAGE_CONTEXT',
  });

  if (!response.success) {
    throw new Error(response.error.message);
  }

  state.page = response.payload.page;
  state.domainProfile = response.payload.domainProfile;
  state.tabProfile = response.payload.tabProfile;

  const activeProfile = getProfileForScope(state.selectedScope);
  state.selectedPreset =
    activeProfile?.preset === 'custom' ||
    (activeProfile?.preset && isBuiltInPresetId(activeProfile.preset))
      ? activeProfile.preset
      : 'default';
  state.customUaValue = activeProfile?.preset === 'custom' ? activeProfile.userAgent : '';

  render();
}

async function refreshViewport(): Promise<void> {
  if (!state.page?.supported) {
    state.viewportInspection = null;
    setStatus('info', 'viewport 조회는 일반 http/https 페이지에서만 사용할 수 있습니다.');
    render();
    return;
  }

  const response = await sendMessage({
    type: 'INSPECT_VIEWPORT',
  });

  if (!response.success) {
    throw new Error(response.error.message);
  }

  state.viewportInspection = response.payload.inspection;
  state.viewportScaleInput = extractInitialScale(response.payload.inspection.content);
  render();
}

function updateScope(scope: UaScope): void {
  state.selectedScope = scope;

  const profile = getProfileForScope(scope);
  state.selectedPreset =
    profile?.preset === 'custom' || (profile?.preset && isBuiltInPresetId(profile.preset))
      ? profile.preset
      : 'default';
  state.customUaValue = profile?.preset === 'custom' ? profile.userAgent : '';
  render();
}

function getProfileForScope(scope: UaScope): StoredUaProfile | null {
  return scope === 'tab' ? state.tabProfile : state.domainProfile;
}

function extractInitialScale(viewportContent: string | null): string {
  if (!viewportContent) {
    return DEFAULT_INITIAL_SCALE;
  }

  const parts = viewportContent.split(',').map((part) => part.trim());
  const initialScalePart = parts.find((part) => part.startsWith('initial-scale='));

  if (!initialScalePart) {
    return DEFAULT_INITIAL_SCALE;
  }

  const value = initialScalePart.split('=')[1]?.trim();
  return value || DEFAULT_INITIAL_SCALE;
}

function buildInitialScaleContent(value: string): string {
  const normalizedValue = value.trim() || DEFAULT_INITIAL_SCALE;
  return `initial-scale=${normalizedValue}`;
}

async function sendMessage<TRequest extends RuntimeRequest>(
  request: TRequest,
): Promise<Extract<RuntimeResponse, { type: TRequest['type'] }>> {
  return await chrome.runtime.sendMessage(request);
}

async function withStatus(
  tone: 'info' | 'success' | 'error',
  text: string,
  action: () => Promise<void>,
): Promise<void> {
  state.loading = true;
  setStatus(tone, text);

  try {
    await action();
  } catch (error) {
    setStatus(
      'error',
      error instanceof Error ? error.message : '예상하지 못한 팝업 오류가 발생했습니다.',
    );
  } finally {
    state.loading = false;
    render();
  }
}

function setStatus(tone: 'info' | 'success' | 'error', text: string): void {
  state.status = { tone, text };
  render();
}

function render(): void {
  const page = state.page;
  const viewport = state.viewportInspection;
  const isSupportedPage = page?.supported ?? false;

  elements.hostname.textContent = page?.hostname || '확인 불가';
  elements.pageNote.textContent = page
    ? page.supported
      ? '위에 표시된 현재 페이지와 호스트 기준으로 설정이 적용됩니다. 도메인 범위는 정확히 같은 호스트에만 매칭됩니다.'
      : '이 페이지는 확장 프로그램에서 viewport 수정이나 도메인 범위 UA 적용을 지원하지 않습니다.'
    : '현재 활성 탭 정보를 읽는 중...';

  elements.viewportStatus.textContent = viewport
    ? viewport.exists
      ? 'viewport 태그가 감지되었습니다'
      : 'viewport 태그가 없습니다'
    : 'viewport 상태를 아직 읽지 못했습니다';

  if (!viewport) {
    elements.viewportDetails.textContent =
      '현재 페이지의 viewport 메타 태그를 읽어오면 여기에서 상태와 값을 확인할 수 있습니다.';
  } else if (!viewport.exists) {
    elements.viewportDetails.textContent =
      '현재 페이지에는 viewport 태그가 없습니다. 적용하면 head 영역에 새 태그를 추가합니다.';
  } else if (viewport.duplicateCount > 0) {
    elements.viewportDetails.textContent = `현재 전체 값: ${viewport.content ?? '(비어 있음)'} | 중복 태그 수: ${viewport.duplicateCount}`;
  } else {
    elements.viewportDetails.textContent = `현재 전체 값: ${viewport.content ?? '(비어 있음)'}`;
  }

  elements.viewportInput.value = state.viewportScaleInput;
  elements.viewportApply.disabled =
    state.loading || !isSupportedPage || !state.viewportScaleInput.trim();
  elements.viewportDelete.disabled = state.loading || !isSupportedPage || !viewport?.exists;
  elements.viewportRefresh.disabled = state.loading || !isSupportedPage;

  elements.uaSelect.value = state.selectedPreset;
  elements.uaCustomWrap.hidden = state.selectedPreset !== 'custom';
  elements.uaCustomInput.value = state.customUaValue;
  elements.uaCustomInput.disabled = state.loading || state.selectedPreset !== 'custom';

  elements.scopeTab.checked = state.selectedScope === 'tab';
  elements.scopeDomain.checked = state.selectedScope === 'domain';
  elements.scopeDomain.disabled = state.loading || !isSupportedPage;
  elements.scopeTab.disabled = state.loading;
  elements.scopeInfo.textContent =
    state.selectedScope === 'tab'
      ? '현재 탭 범위는 세션 규칙을 사용하며 브라우저를 다시 시작하면 유지되지 않습니다. 빠르게 테스트할 때 적합합니다.'
      : '현재 도메인 범위는 storage와 동적 규칙을 사용하며, 지금 보고 있는 정확한 호스트 이름에만 적용됩니다.';

  elements.activeTabUa.textContent = describeUaProfile(
    state.tabProfile,
    '현재 탭에 적용된 UA 규칙이 없습니다.',
  );
  elements.activeDomainUa.textContent = describeUaProfile(
    state.domainProfile,
    '현재 도메인에 적용된 UA 규칙이 없습니다.',
  );

  const customInvalid = state.selectedPreset === 'custom' && !state.customUaValue.trim();
  elements.uaApply.disabled =
    state.loading || (state.selectedScope === 'domain' && !isSupportedPage) || customInvalid;
  elements.uaReset.disabled =
    state.loading || (state.selectedScope === 'domain' ? !state.domainProfile : !state.tabProfile);
  elements.resetAll.disabled = state.loading || !page;

  elements.status.dataset.tone = state.status?.tone ?? 'info';
  elements.status.textContent = state.status?.text ?? '준비됨';
}

function describeUaProfile(profile: StoredUaProfile | null, fallback: string): string {
  if (!profile) {
    return fallback;
  }

  const presetLabel = getPresetLabel(profile.preset);
  return `${presetLabel}: ${profile.userAgent}`;
}

function getElement<TElement extends HTMLElement>(id: string): TElement {
  const element = document.getElementById(id);

  if (!element) {
    throw new Error(`Missing popup element: ${id}`);
  }

  return element as TElement;
}
