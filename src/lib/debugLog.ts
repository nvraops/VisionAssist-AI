export type DebugLevel = 'info' | 'error';

export interface DebugEntry {
  id: number;
  time: string;
  level: DebugLevel;
  source: string;
  message: string;
}

const MAX_DEBUG_ENTRIES = 20;

let nextEntryId = 1;
let entries: DebugEntry[] = [];
const listeners = new Set<() => void>();
let handlersInstalled = false;

function formatTime(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function formatErrorValue(err: unknown): string {
  if (err instanceof Error) {
    return err.message || err.name;
  }
  if (typeof err === 'string') {
    return err;
  }
  try {
    return JSON.stringify(err);
  } catch {
    return String(err);
  }
}

function notifyListeners(): void {
  for (const listener of listeners) {
    listener();
  }
}

function appendEntry(level: DebugLevel, source: string, message: string): void {
  const entry: DebugEntry = {
    id: nextEntryId++,
    time: formatTime(),
    level,
    source,
    message,
  };
  entries = [entry, ...entries].slice(0, MAX_DEBUG_ENTRIES);
  notifyListeners();
}

export function logDebugEvent(source: string, message: string): void {
  appendEntry('info', source, message);
}

export function logDebugError(source: string, err: unknown): void {
  appendEntry('error', source, formatErrorValue(err));
}

export function getDebugEntries(): DebugEntry[] {
  return entries;
}

export function clearDebugEntries(): void {
  entries = [];
  notifyListeners();
}

export function subscribeDebugLog(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Installs idempotent global listeners for unhandled errors and promise rejections.
 */
export function installGlobalErrorHandlers(): void {
  if (handlersInstalled || typeof window === 'undefined') {
    return;
  }
  handlersInstalled = true;

  window.addEventListener('error', (event) => {
    const location = event.filename
      ? ` (${event.filename}:${event.lineno})`
      : '';
    const detail = event.error
      ? formatErrorValue(event.error)
      : event.message || 'Unknown runtime error';
    logDebugError('window.error', `${detail}${location}`);
  });

  window.addEventListener('unhandledrejection', (event) => {
    logDebugError('unhandledrejection', event.reason);
  });
}
