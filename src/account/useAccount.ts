// The imported account, saved on this device (IndexedDB, like teams and runs). Never uploaded.

import { usePersistentState } from '../usePersistentState';
import type { Account } from './good';

const KEY = 'account';

/** Keeps a saved account only if it still has the shape this version reads. */
export function cleanAccount(saved: unknown): Account | null {
  const a = saved as Account | null;
  if (!a || typeof a !== 'object' || typeof a.importedAt !== 'string' || !a.builds || typeof a.builds !== 'object') return null;
  return { importedAt: a.importedAt, source: a.source ?? 'GOOD export', builds: a.builds, unknown: Array.isArray(a.unknown) ? a.unknown : [] };
}

export function useAccount() {
  const [account, setAccount] = usePersistentState<Account | null>(KEY, null, cleanAccount);
  return { account, setAccount };
}
