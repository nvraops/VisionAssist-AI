import { useCallback, useEffect, useState } from 'react';
import { logDebugError, logDebugEvent } from '../lib/debugLog';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export interface UseInstallPromptResult {
  canInstall: boolean;
  promptInstall: () => Promise<boolean>;
}

export function useInstallPrompt(): UseInstallPromptResult {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    const onBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
      logDebugEvent('pwa', 'Install prompt available');
    };

    const onAppInstalled = () => {
      setDeferredPrompt(null);
      logDebugEvent('pwa', 'App installed to home screen');
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    window.addEventListener('appinstalled', onAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  const promptInstall = useCallback(async (): Promise<boolean> => {
    if (!deferredPrompt) {
      return false;
    }

    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      logDebugEvent('pwa', `Install prompt ${choice.outcome}`);
      setDeferredPrompt(null);
      return choice.outcome === 'accepted';
    } catch (err) {
      logDebugError('pwa', err);
      return false;
    }
  }, [deferredPrompt]);

  return {
    canInstall: deferredPrompt !== null,
    promptInstall,
  };
}
