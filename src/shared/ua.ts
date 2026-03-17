import { UA_PRESETS } from './constants';
import type { StoredUaProfile, UaPresetId, UaProfileInput } from './types';

const LEGACY_PRESET_MAP = {
  'chrome-desktop': 'pc',
  'chrome-android': 'mobile',
  'safari-iphone': 'ios-13',
  'safari-ipad': 'ios-13',
} as const;

type ResolvedUaProfile =
  | { kind: 'default' }
  | {
      kind: 'override';
      profile: StoredUaProfile;
    };

export function isBuiltInPresetId(preset: string): preset is Exclude<UaPresetId, 'custom'> {
  return preset in UA_PRESETS;
}

export function isStoredPresetId(preset: string): preset is StoredUaProfile['preset'] {
  return preset !== 'default' && (preset === 'custom' || isBuiltInPresetId(preset));
}

export function getPresetLabel(preset: StoredUaProfile['preset'] | 'default'): string {
  if (preset === 'custom') {
    return 'Custom';
  }

  return UA_PRESETS[preset].label;
}

export function normalizeStoredProfile(profile: {
  preset: string;
  userAgent: string;
  updatedAt: string;
}): StoredUaProfile {
  if (profile.preset === 'custom') {
    return {
      preset: 'custom',
      updatedAt: profile.updatedAt,
      userAgent: profile.userAgent,
    };
  }

  const migratedPreset = LEGACY_PRESET_MAP[profile.preset as keyof typeof LEGACY_PRESET_MAP];

  if (migratedPreset) {
    return {
      preset: migratedPreset,
      updatedAt: profile.updatedAt,
      userAgent: profile.userAgent,
    };
  }

  if (isStoredPresetId(profile.preset)) {
    return {
      preset: profile.preset,
      updatedAt: profile.updatedAt,
      userAgent: profile.userAgent,
    };
  }

  return {
    preset: derivePresetFromUserAgent(profile.userAgent) as StoredUaProfile['preset'],
    updatedAt: profile.updatedAt,
    userAgent: profile.userAgent,
  };
}

export function resolveUaProfileInput(input: UaProfileInput): ResolvedUaProfile {
  if (input.preset === 'default') {
    return { kind: 'default' };
  }

  if (input.preset === 'custom') {
    const trimmedValue = input.customValue.trim();

    if (!trimmedValue) {
      throw new Error('Custom User-Agent value is required.');
    }

    return {
      kind: 'override',
      profile: {
        preset: 'custom',
        updatedAt: new Date().toISOString(),
        userAgent: trimmedValue,
      },
    };
  }

  if (!isBuiltInPresetId(input.preset)) {
    throw new Error('Unsupported User-Agent preset.');
  }

  return {
    kind: 'override',
    profile: {
      preset: input.preset,
      updatedAt: new Date().toISOString(),
      userAgent: UA_PRESETS[input.preset].userAgent as string,
    },
  };
}

export function derivePresetFromUserAgent(userAgent: string): UaPresetId {
  for (const preset of Object.values(UA_PRESETS)) {
    if (preset.userAgent === userAgent) {
      return preset.id;
    }
  }

  return 'custom';
}

export function profileFromUserAgent(userAgent: string): StoredUaProfile {
  return {
    preset: derivePresetFromUserAgent(userAgent) as StoredUaProfile['preset'],
    updatedAt: new Date(0).toISOString(),
    userAgent,
  };
}
