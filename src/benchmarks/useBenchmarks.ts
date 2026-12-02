// The boss data (public/benchmarks.json), updated every day by .github/workflows/benchmarks.yml.
// It's a separate file, not part of the app, so new boss data shows without an app update; the
// service worker keeps the last copy for offline use (vite.config.ts: network first).

import { useCallback, useEffect, useState } from 'react';
import type { Benchmarks } from './benchmarks';

const URL_ = `${import.meta.env.BASE_URL}benchmarks.json`;
let cached: Benchmarks | undefined;

async function fetchBenchmarks(cache: RequestCache): Promise<Benchmarks> {
  const r = await fetch(URL_, { cache });
  if (!r.ok) throw new Error(`benchmarks.json: ${r.status}`);
  return (cached = (await r.json()) as Benchmarks);
}

export type CheckStatus = 'idle' | 'checking' | 'new' | 'same' | 'error';

export function useBenchmarks() {
  const [data, setData] = useState<Benchmarks | undefined>(cached);
  const [failed, setFailed] = useState(false);
  const [status, setStatus] = useState<CheckStatus>('idle');
  useEffect(() => {
    if (cached) return;
    let alive = true;
    fetchBenchmarks('no-cache')
      .then((b) => alive && setData(b))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, []);
  /** "Check for new boss data": fetches the latest published copy now. */
  const check = useCallback(async () => {
    setStatus('checking');
    const before = cached && JSON.stringify(cached);
    try {
      const b = await fetchBenchmarks('reload');
      setData(b);
      setFailed(false);
      setStatus(JSON.stringify(b) === before ? 'same' : 'new');
    } catch {
      setStatus('error');
    }
  }, []);
  return { data, failed, status, check };
}
