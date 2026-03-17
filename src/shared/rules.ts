import { RULE_ID_BASE } from './constants';
import { normalizeHostname } from './domain';

export function getTabRuleId(tabId: number): number {
  return RULE_ID_BASE.tab + tabId;
}

export function getDomainRuleId(hostname: string): number {
  const normalized = normalizeHostname(hostname);
  let hash = 0;

  for (const char of normalized) {
    hash = (hash * 31 + char.charCodeAt(0)) % 1_000_000;
  }

  return RULE_ID_BASE.domain + hash;
}
