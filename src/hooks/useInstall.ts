'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import {
  type BeforeInstallPromptEvent,
  isStandalone,
  getPlatform,
  readCapturedPrompt,
  storeCapturedPrompt,
  waitForInstallPrompt,
  ensureServiceWorkerReady,
  clearInstallReloadFlag,
} from '@/lib/pwa';
import { trackEvent } from '@/lib/trackEvent';

export function useInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showButton, setShowButton] = useState(false);
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const [platform, setPlatform] = useState<'ios' | 'android' | 'desktop'>('desktop');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const deferredPromptRef = useRef<BeforeInstallPromptEvent | null>(null);

  const syncPrompt = useCallback((prompt: BeforeInstallPromptEvent | null) => {
    deferredPromptRef.current = prompt;
    setDeferredPrompt(prompt);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || isStandalone()) {
      setShowButton(false);
      return;
    }

    setPlatform(getPlatform());
    setShowButton(true);

    const capturedPrompt = readCapturedPrompt();
    if (capturedPrompt) {
      syncPrompt(capturedPrompt);
    }

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      const prompt = e as BeforeInstallPromptEvent;
      storeCapturedPrompt(prompt);
      syncPrompt(prompt);
      trackEvent('install_prompt_available');
    };

    const handleInstallReady = () => {
      const prompt = readCapturedPrompt();
      if (prompt) syncPrompt(prompt);
    };

    const handleAppInstalled = () => {
      setShowButton(false);
      setIsSheetOpen(false);
      syncPrompt(null);
      storeCapturedPrompt(undefined);
      clearInstallReloadFlag();
      trackEvent('installed');
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('zeno-install-ready', handleInstallReady);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('zeno-install-ready', handleInstallReady);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, [syncPrompt]);

  useEffect(() => {
    if (toastMessage) {
      const timer = setTimeout(() => setToastMessage(null), 3000);
      return () => clearTimeout(timer);
    }
  }, [toastMessage]);

  const runNativePrompt = useCallback(async (prompt: BeforeInstallPromptEvent) => {
    await prompt.prompt();
    const { outcome } = await prompt.userChoice;
    syncPrompt(null);
    storeCapturedPrompt(undefined);
    trackEvent(outcome === 'accepted' ? 'install_accepted' : 'install_dismissed');

    if (outcome === 'accepted') {
      setShowButton(false);
      clearInstallReloadFlag();
    }
  }, [syncPrompt]);

  const tryNativeInstall = useCallback(async (): Promise<boolean> => {
    const prompt = deferredPromptRef.current ?? readCapturedPrompt();
    if (!prompt) return false;

    try {
      await runNativePrompt(prompt);
      return true;
    } catch {
      syncPrompt(null);
      storeCapturedPrompt(undefined);
      return false;
    }
  }, [runNativePrompt, syncPrompt]);

  const promptInstall = useCallback(async () => {
    if (await tryNativeInstall()) return;

    const latePrompt = await waitForInstallPrompt(600);
    if (latePrompt) {
      syncPrompt(latePrompt);
      if (await tryNativeInstall()) return;
    }

    const swState = await ensureServiceWorkerReady();
    if (swState === 'reloading') return;

    if (await tryNativeInstall()) return;

    trackEvent('manual_instructions_shown');
    setIsSheetOpen(true);
  }, [tryNativeInstall, syncPrompt]);

  const closeSheet = () => setIsSheetOpen(false);

  return {
    showButton,
    isSheetOpen,
    platform,
    promptInstall,
    closeSheet,
    toastMessage,
    setToastMessage,
  };
}
