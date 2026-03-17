import { STORAGE_KEY } from './constants';
import type { StorageState } from './types';
import { normalizeHostname } from './domain';
import { normalizeStoredProfile } from './ua';

export const DEFAULT_STORAGE_STATE: StorageState = {
  domainUaProfiles: {},
};

export async function readStorageState(): Promise<StorageState> {
  const result = await chrome.storage.local.get(STORAGE_KEY);
  const state = result[STORAGE_KEY] as StorageState | undefined;

  if (!state) {
    return DEFAULT_STORAGE_STATE;
  }

  return {
    domainUaProfiles: Object.fromEntries(
      Object.entries(state.domainUaProfiles ?? {}).map(([hostname, profile]) => [
        normalizeHostname(hostname),
        normalizeStoredProfile(profile),
      ]),
    ),
  };
}

export async function writeStorageState(state: StorageState): Promise<void> {
  await chrome.storage.local.set({
    [STORAGE_KEY]: state,
  });
}
