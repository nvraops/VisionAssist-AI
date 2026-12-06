import { useState } from 'react';
import {
  formatVideoResultsForCopy,
  type VideoDetectionEntry,
  type VideoSummaryItem,
} from '../lib/videoResults';

interface VideoResultsPanelProps {
  fileName: string | null;
  summary: VideoSummaryItem[];
  entries: VideoDetectionEntry[];
  onClear: () => void;
}

export function VideoResultsPanel({
  fileName,
  summary,
  entries,
  onClear,
}: VideoResultsPanelProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    const text = formatVideoResultsForCopy(
      fileName || 'Local video',
      summary,
      entries,
    );
    try {
      await navigator.clipboard?.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard errors on restricted browsers.
    }
  };

  return (
    <section
      className="video-results-panel"
      aria-label="Video file detection results"
      aria-live="polite"
    >
      <div className="video-results-header">
        <div className="video-results-summary">
          {summary.length > 0
            ? `Seen: ${summary.map((s) => `${s.label} (${s.count})`).join(', ')}`
            : 'No objects detected yet'}
        </div>

        <div className="video-results-actions">
          <button
            type="button"
            className="btn-mini"
            aria-label="Copy results"
            onClick={() => void handleCopy()}
          >
            {copied ? 'Copied' : 'Copy results'}
          </button>
          <button
            type="button"
            className="btn-mini"
            aria-label="Clear video detection results"
            onClick={onClear}
          >
            Clear
          </button>
        </div>
      </div>

      {entries.length > 0 && (
        <ul className="video-results-list">
          {entries.map((entry) => (
            <li key={entry.id} className="video-results-item">
              <span className="video-results-time">[{entry.timestampLabel}]</span>{' '}
              <span>
                {entry.items
                  .map((it) => `${it.label} (${it.position}, ${it.distance}, ${it.score}%)`)
                  .join(' • ')}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
