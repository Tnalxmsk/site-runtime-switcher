import { SUPPORTED_PROTOCOLS } from './constants';

export function isSupportedUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return SUPPORTED_PROTOCOLS.has(parsed.protocol);
  } catch {
    return false;
  }
}

export function getHostnameFromUrl(url: string): string | null {
  if (!isSupportedUrl(url)) {
    return null;
  }

  return new URL(url).hostname;
}

export function normalizeHostname(hostname: string): string {
  return hostname.trim().toLowerCase();
}
