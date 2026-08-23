'use client';

import { useState, useEffect } from 'react';
import { useLocale } from '@/lib/LocaleContext';

export function useServiceWorker(setToastMessage: (msg: string | null) => void) {
  const { t } = useLocale();
  const { install } = t;
  const [updateWorker, setUpdateWorker] = useState<ServiceWorker | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;

    const handleControllerChange = () => {
      window.location.reload();
    };

    navigator.serviceWorker.addEventListener('controllerchange', handleControllerChange);

    const registerAndWatch = async () => {
      try {
        const registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' });

        const checkForUpdate = () => {
          const waitingWorker = registration.waiting;
          if (waitingWorker) {
            setUpdateWorker(waitingWorker);
            setToastMessage(install.updatePrompt);
          }
        };

        checkForUpdate();

        registration.addEventListener('updatefound', () => {
          const installingWorker = registration.installing;
          if (!installingWorker) return;

          installingWorker.addEventListener('statechange', () => {
            if (installingWorker.state === 'installed' && navigator.serviceWorker.controller) {
              checkForUpdate();
            }
          });
        });
      } catch (error) {
        console.warn('Service worker registration failed', error);
      }
    };

    void registerAndWatch();

    return () => {
      navigator.serviceWorker.removeEventListener('controllerchange', handleControllerChange);
    };
  }, [install.updatePrompt, setToastMessage]);

  const applyUpdate = () => {
    if (updateWorker) {
      updateWorker.postMessage('SKIP_WAITING');
    }
  };

  return {
    hasUpdate: !!updateWorker,
    applyUpdate,
  };
}
