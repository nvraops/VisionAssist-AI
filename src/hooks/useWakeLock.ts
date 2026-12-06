import { useCallback, useEffect, useRef } from 'react';
import { logDebugEvent } from '../lib/debugLog';

interface WakeLockSentinelLike {
  released?: boolean;
  release: () => Promise<void>;
}

interface NavigatorWithWakeLock {
  wakeLock?: {
    request: (type: 'screen') => Promise<WakeLockSentinelLike>;
  };
}

/**
 * Acquires Screen Wake Lock while `active` is true (e.g. while camera is running)
 * and releases it on stop or unmount, logging unsupported/failure states to Debug.
 */
export function useWakeLock(active: boolean): void {
  const sentinelRef = useRef<WakeLockSentinelLike | null>(null);
  const loggedUnsupportedRef = useRef(false);

  const releaseLock = useCallback(async () => {
    const sentinel = sentinelRef.current;
    sentinelRef.current = null;
    if (!sentinel) {
      return;
    }
    try {
      await sentinel.release();
      logDebugEvent('wake-lock', 'Screen wake lock released');
    } catch {
      // Ignore release errors when document already lost lock.
    }
  }, []);

  const acquireLock = useCallback(async () => {
    if (typeof navigator === 'undefined') {
      return;
    }

    const nav = navigator as NavigatorWithWakeLock;
    if (!nav.wakeLock || typeof nav.wakeLock.request !== 'function') {
      if (!loggedUnsupportedRef.current) {
        loggedUnsupportedRef.current = true;
        logDebugEvent('wake-lock', 'Screen Wake Lock API unsupported on this browser');
      }
      return;
    }

    if (sentinelRef.current && !sentinelRef.current.released) {
      return;
    }

    try {
      const sentinel = await nav.wakeLock.request('screen');
      sentinelRef.current = sentinel;
      logDebugEvent('wake-lock', 'Screen wake lock acquired');
    } catch (err) {
      const detail = err instanceof Error ? err.message : 'Request failed';
      logDebugEvent('wake-lock', `Screen wake lock unavailable: ${detail}`);
    }
  }, []);

  useEffect(() => {
    if (!active) {
      void releaseLock();
      return;
    }

    if (typeof document === 'undefined' || document.visibilityState === 'visible') {
      void acquireLock();
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void acquireLock();
      } else {
        void releaseLock();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      void releaseLock();
    };
  }, [active, acquireLock, releaseLock]);
}
