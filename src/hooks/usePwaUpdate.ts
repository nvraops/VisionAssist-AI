import { useCallback, useEffect, useRef } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { logDebugError, logDebugEvent } from '../lib/debugLog';

export interface UsePwaUpdateOptions {
  onUpdateAvailable?: () => void;
}

export interface UsePwaUpdateResult {
  needRefresh: boolean;
  offlineReady: boolean;
  applyUpdate: () => Promise<void>;
}

export function usePwaUpdate(
  options: UsePwaUpdateOptions = {},
): UsePwaUpdateResult {
  const onUpdateAvailableRef = useRef(options.onUpdateAvailable);
  const announcedRef = useRef(false);

  useEffect(() => {
    onUpdateAvailableRef.current = options.onUpdateAvailable;
  }, [options.onUpdateAvailable]);

  const {
    needRefresh: [needRefresh],
    offlineReady: [offlineReady],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(swUrl) {
      logDebugEvent('pwa', `Service worker registered (${swUrl})`);
    },
    onRegisterError(error) {
      logDebugError('pwa', error);
    },
    onOfflineReady() {
      logDebugEvent('pwa', 'Offline cache ready');
    },
    onNeedRefresh() {
      logDebugEvent('pwa', 'Update available');
    },
  });

  useEffect(() => {
    if (needRefresh && !announcedRef.current) {
      announcedRef.current = true;
      onUpdateAvailableRef.current?.();
    }
  }, [needRefresh]);

  const applyUpdate = useCallback(async () => {
    logDebugEvent('pwa', 'Applying app update');
    await updateServiceWorker(true);
  }, [updateServiceWorker]);

  return {
    needRefresh,
    offlineReady,
    applyUpdate,
  };
}
