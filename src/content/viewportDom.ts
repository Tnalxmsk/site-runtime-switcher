import type { ViewportActionResult, ViewportInspection } from '../shared/types';

export type ViewportOperation =
  | { mode: 'inspect' }
  | { mode: 'apply'; content: string }
  | { mode: 'delete' };

export type ViewportOperationResponse = {
  inspection: ViewportInspection;
  result: ViewportActionResult;
};

export function executeViewportOperation(operation: ViewportOperation): ViewportOperationResponse {
  const inspectViewportState = (): {
    allTags: HTMLMetaElement[];
    inspection: ViewportInspection;
  } => {
    const allTags = Array.from(document.querySelectorAll<HTMLMetaElement>('meta[name="viewport"]'));
    const primaryTag = allTags[0] ?? null;

    return {
      allTags,
      inspection: {
        exists: primaryTag !== null,
        content: primaryTag?.getAttribute('content') ?? null,
        duplicateCount: Math.max(0, allTags.length - 1),
      },
    };
  };

  const ensureHeadElement = (): HTMLHeadElement => {
    if (document.head) {
      return document.head;
    }

    const head = document.createElement('head');
    const root = document.documentElement;

    if (!root) {
      throw new Error('The current document does not have a root element.');
    }

    root.insertBefore(head, root.firstChild);

    return head;
  };

  if (!(document instanceof HTMLDocument)) {
    throw new Error('Viewport operations are only supported on HTML documents.');
  }

  const { allTags } = inspectViewportState();

  if (operation.mode === 'inspect') {
    return {
      inspection: inspectViewportState().inspection,
      result: {
        action: 'inspect',
        updated: false,
      },
    };
  }

  if (operation.mode === 'delete') {
    for (const tag of allTags) {
      tag.remove();
    }

    return {
      inspection: inspectViewportState().inspection,
      result: {
        action: 'delete',
        updated: allTags.length > 0,
      },
    };
  }

  const head = ensureHeadElement();
  const primaryTag = allTags[0] ?? document.createElement('meta');

  primaryTag.setAttribute('name', 'viewport');
  primaryTag.setAttribute('content', operation.content);

  if (!allTags[0]) {
    head.append(primaryTag);
  }

  return {
    inspection: inspectViewportState().inspection,
    result: {
      action: 'apply',
      updated: true,
    },
  };
}
