export type UaPresetId = 'default' | 'pc' | 'mobile' | 'tv' | 'car' | 'ios-13' | 'custom';

export type UaScope = 'tab' | 'domain';

export type UaPresetDefinition = {
  id: Exclude<UaPresetId, 'custom'>;
  label: string;
  userAgent: string | null;
};

export type UaProfileInput = {
  preset: UaPresetId;
  customValue: string;
};

export type StoredUaProfile = {
  preset: Exclude<UaPresetId, 'default'>;
  userAgent: string;
  updatedAt: string;
};

export type StorageState = {
  domainUaProfiles: Record<string, StoredUaProfile>;
};

export type PageContext = {
  tabId: number;
  url: string;
  hostname: string;
  supported: boolean;
};

export type ViewportInspection = {
  exists: boolean;
  content: string | null;
  duplicateCount: number;
};

export type ViewportActionResult = {
  action: 'inspect' | 'apply' | 'delete';
  updated: boolean;
};
