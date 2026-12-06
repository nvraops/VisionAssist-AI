import { useSyncExternalStore } from 'react';
import { BUILD_STAMP } from '../lib/buildInfo';
import {
  clearDebugEntries,
  getDebugEntries,
  subscribeDebugLog,
} from '../lib/debugLog';

interface DebugPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

export function DebugPanel({ isOpen, onClose }: DebugPanelProps) {
  const entries = useSyncExternalStore(subscribeDebugLog, getDebugEntries);

  if (!isOpen) {
    return null;
  }

  const handleCopy = async () => {
    const text = entries
      .map((e) => `[${e.time}] ${e.level.toUpperCase()} (${e.source}): ${e.message}`)
      .join('\n');
    try {
      await navigator.clipboard?.writeText(text || 'No debug events recorded.');
    } catch {
      // Ignore clipboard errors on restricted browsers.
    }
  };

  return (
    <section
      id="debug-panel"
      className="debug-panel"
      aria-label="Debug event and error log"
    >
      <div className="debug-panel-header">
        <span className="debug-panel-title">
          Debug ({entries.length}/20) • {BUILD_STAMP}
        </span>
        <div className="debug-panel-actions">
          <button
            type="button"
            className="btn-mini"
            onClick={handleCopy}
            aria-label="Copy debug log"
          >
            Copy
          </button>
          <button
            type="button"
            className="btn-mini"
            onClick={clearDebugEntries}
            aria-label="Clear debug log"
          >
            Clear
          </button>
          <button
            type="button"
            className="btn-mini"
            onClick={onClose}
            aria-label="Close debug panel"
          >
            Close
          </button>
        </div>
      </div>

      {entries.length === 0 ? (
        <p className="debug-empty">No events or errors logged yet.</p>
      ) : (
        <ul className="debug-list">
          {entries.map((entry) => (
            <li
              key={entry.id}
              className={`debug-item debug-item-${entry.level}`}
            >
              <span className="debug-meta">
                [{entry.time}] {entry.source}
              </span>{' '}
              <span className="debug-msg">{entry.message}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
