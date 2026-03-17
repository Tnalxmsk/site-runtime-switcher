import type { UaPresetDefinition, UaPresetId } from './types';

export const RULE_ID_BASE = {
  tab: 1_000_000,
  domain: 10_000_000,
} as const;

export const STORAGE_KEY = 'siteRuntimeSwitcherState';

export const SUPPORTED_PROTOCOLS = new Set(['http:', 'https:']);

export const DEFAULT_VIEWPORT_CONTENT = 'width=device-width, initial-scale=1';

export const UA_PRESET_ORDER: UaPresetId[] = [
  'default',
  'pc',
  'mobile',
  'tv',
  'car',
  'ios-13',
  'custom',
];

export const UA_PRESETS: Record<Exclude<UaPresetId, 'custom'>, UaPresetDefinition> = {
  default: {
    id: 'default',
    label: '기본값',
    userAgent: null,
  },
  pc: {
    id: 'pc',
    label: 'PC',
    userAgent:
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  },
  mobile: {
    id: 'mobile',
    label: '모바일',
    userAgent:
      'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
  },
  tv: {
    id: 'tv',
    label: 'TV',
    userAgent:
      'Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/108.0.5359.211 Safari/537.36 WebAppManager',
  },
  car: {
    id: 'car',
    label: '차량',
    userAgent:
      'Mozilla/5.0 (X11; ccNC; Linux aarch64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/92.0.4515.131 Mobile Safari/537.36',
  },
  'ios-13': {
    id: 'ios-13',
    label: 'iOS 13',
    userAgent:
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_3) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/80.0.3987.163 Safari/537.36',
  },
};
