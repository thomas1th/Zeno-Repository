export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
  prompt(): Promise<void>;
}

declare global {
  interface Window {
    __deferredInstallPrompt?: BeforeInstallPromptEvent;
  }
}

const SW_RELOAD_KEY = 'zeno-sw-reload';

export function isStandalone() {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export function getPlatform(): 'ios' | 'android' | 'desktop' {
  if (typeof navigator === 'undefined') return 'desktop';
  const ua = navigator.userAgent || '';
  const isIOS = /iphone|ipad|ipod/i.test(ua) && !(window as Window & { MSStream?: unknown }).MSStream;
  const isAndroid = /android/i.test(ua);
  if (isIOS) return 'ios';
  if (isAndroid) return 'android';
  return 'desktop';
}

export function readCapturedPrompt() {
  if (typeof window === 'undefined') return null;
  return window.__deferredInstallPrompt ?? null;
}

export function storeCapturedPrompt(prompt: BeforeInstallPromptEvent | null | undefined) {
  if (typeof window === 'undefined') return;
  window.__deferredInstallPrompt = prompt ?? undefined;
}

export function waitForInstallPrompt(timeoutMs: number) {
  const existing = readCapturedPrompt();
  if (existing) return Promise.resolve(existing);

  return new Promise<BeforeInstallPromptEvent | null>((resolve) => {
    const onReady = () => {
      window.clearTimeout(timer);
      window.removeEventListener('zeno-install-ready', onReady);
      resolve(readCapturedPrompt());
    };

    const timer = window.setTimeout(() => {
      window.removeEventListener('zeno-install-ready', onReady);
      resolve(readCapturedPrompt());
    }, timeoutMs);

    window.addEventListener('zeno-install-ready', onReady);
  });
}

export async function ensureServiceWorkerReady(): Promise<'ready' | 'reloading' | 'unsupported'> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return 'unsupported';
  }

  try {
    const registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' });

    if (registration.waiting && navigator.serviceWorker.controller) {
      registration.waiting.postMessage('SKIP_WAITING');
    }

    if (!navigator.serviceWorker.controller) {
      const reloaded = sessionStorage.getItem(SW_RELOAD_KEY);
      if (!reloaded) {
        sessionStorage.setItem(SW_RELOAD_KEY, '1');
        window.location.reload();
        return 'reloading';
      }
    }

    return 'ready';
  } catch {
    return 'unsupported';
  }
}

export function clearInstallReloadFlag() {
  if (typeof window === 'undefined') return;
  sessionStorage.removeItem(SW_RELOAD_KEY);
}
