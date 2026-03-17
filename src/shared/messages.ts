import type {
  PageContext,
  StoredUaProfile,
  UaProfileInput,
  ViewportActionResult,
  ViewportInspection,
} from './types';

export type RuntimeRequest =
  | { type: 'GET_PAGE_CONTEXT' }
  | { type: 'INSPECT_VIEWPORT' }
  | { type: 'APPLY_VIEWPORT'; payload: { content: string } }
  | { type: 'DELETE_VIEWPORT' }
  | { type: 'APPLY_UA'; payload: { scope: 'tab' | 'domain'; profile: UaProfileInput } }
  | { type: 'RESET_UA'; payload: { scope: 'tab' | 'domain' } }
  | { type: 'RESET_ALL' };

export type RuntimeErrorCode =
  | 'INVALID_TAB'
  | 'UNSUPPORTED_URL'
  | 'INVALID_INPUT'
  | 'VIEWPORT_OPERATION_FAILED'
  | 'UA_RULE_OPERATION_FAILED'
  | 'STORAGE_OPERATION_FAILED'
  | 'UNKNOWN';

export type RuntimeError = {
  code: RuntimeErrorCode;
  message: string;
};

type SuccessResponse<TType extends string, TPayload> = {
  success: true;
  type: TType;
  payload: TPayload;
};

type FailureResponse<TType extends RuntimeResponse['type']> = {
  success: false;
  type: TType;
  error: RuntimeError;
};

export type RuntimeResponse =
  | SuccessResponse<
      'GET_PAGE_CONTEXT',
      {
        page: PageContext;
        domainProfile: StoredUaProfile | null;
        tabProfile: StoredUaProfile | null;
      }
    >
  | SuccessResponse<'INSPECT_VIEWPORT', { inspection: ViewportInspection }>
  | SuccessResponse<
      'APPLY_VIEWPORT',
      { inspection: ViewportInspection; result: ViewportActionResult }
    >
  | SuccessResponse<
      'DELETE_VIEWPORT',
      { inspection: ViewportInspection; result: ViewportActionResult }
    >
  | SuccessResponse<'APPLY_UA', { profile: StoredUaProfile | null; reloadRequired: true }>
  | SuccessResponse<'RESET_UA', { scope: 'tab' | 'domain'; reloadRequired: true }>
  | SuccessResponse<'RESET_ALL', { reloadRequired: true }>
  | FailureResponse<'GET_PAGE_CONTEXT'>
  | FailureResponse<'INSPECT_VIEWPORT'>
  | FailureResponse<'APPLY_VIEWPORT'>
  | FailureResponse<'DELETE_VIEWPORT'>
  | FailureResponse<'APPLY_UA'>
  | FailureResponse<'RESET_UA'>
  | FailureResponse<'RESET_ALL'>;
