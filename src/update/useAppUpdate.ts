// App updates (the PWA's service worker, vite-plugin-pwa with registerType 'prompt'): a new version
// is downloaded in the background and the app shows an Update button instead of reloading by itself.
//
// Browsers only look for a new version when the app is opened fresh, so an installed app that stays
// open (or is resumed from the background) could miss one for a long time. So this also checks:
//   - every hour while the app is open,
//   - whenever the app comes back to the foreground,
//   - when you tap "Check for updates" on the Home screen, which says what it found.

import { useCallback, useRef, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';

export type UpdateStatus =
  | 'idle'
  | 'checking'
  /** A new version was found and is downloading (the engine makes it about 8 MB). */
  | 'downloading'
  /** A new version is downloaded: the Update banner is showing. */
  | 'ready'
  | 'latest'
  | 'offline'
  /** No service worker (the local development server). */
  | 'unavailable'
  | 'error';

const HOUR = 60 * 60 * 1000;

export function useAppUpdate() {
  const registration = useRef<ServiceWorkerRegistration | undefined>(undefined);
  const [status, setStatus] = useState<UpdateStatus>('idle');

  const {
    needRefresh: [needRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, r) {
      if (!r) return;
      registration.current = r;
      const quietCheck = () => {
        if (navigator.onLine && !r.installing) r.update().catch(() => undefined);
      };
      setInterval(quietCheck, HOUR);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') quietCheck();
      });
    },
  });

  const check = useCallback(async () => {
    const r = registration.current;
    if (!r) return setStatus('unavailable');
    if (r.waiting) return setStatus('ready');
    if (!navigator.onLine) return setStatus('offline');
    setStatus('checking');
    try {
      await r.update();
    } catch {
      return setStatus(navigator.onLine ? 'error' : 'offline');
    }
    const worker = r.installing;
    if (r.waiting) setStatus('ready');
    else if (worker) {
      setStatus('downloading');
      worker.addEventListener('statechange', () => {
        if (worker.state === 'installed') setStatus('ready');
        else if (worker.state === 'redundant') setStatus('error');
      });
    } else setStatus('latest');
  }, []);

  return { needRefresh, offlineReady, setOfflineReady, updateServiceWorker, status: needRefresh ? 'ready' : status, check };
}

/** What the Home screen says for each status. */
export function updateStatusText(status: UpdateStatus): string {
  switch (status) {
    case 'checking':
      return 'Checking…';
    case 'downloading':
      return 'A new version was found and is downloading. The Update button appears at the top when it’s ready (usually within a minute).';
    case 'ready':
      return 'A new version is ready: tap Update at the top of the screen.';
    case 'latest':
      return 'You have the latest version. Just merged a change? GitHub takes a few minutes to publish it: check again in about 5 minutes.';
    case 'offline':
      return 'You’re offline, so the app can’t check. Try again when you’re connected.';
    case 'unavailable':
      return 'Update checks only work in the published app (not the local development server).';
    case 'error':
      return 'The check didn’t work. Try again in a moment.';
    default:
      return '';
  }
}
