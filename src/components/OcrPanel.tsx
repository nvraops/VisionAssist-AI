import type { OcrLanguage, OcrResult } from '../hooks/useOcr';

interface OcrPanelProps {
  result: OcrResult;
  onReadAgain: (result: OcrResult) => void;
  onClear: () => void;
}

function getLanguageLabel(lang: OcrLanguage): string {
  return lang === 'tam' ? 'Tamil' : 'English';
}

export function OcrPanel({ result, onReadAgain, onClear }: OcrPanelProps) {
  return (
    <section
      className={`ocr-panel ${result.isClear ? 'ocr-panel-clear' : 'ocr-panel-warn'}`}
      aria-label="Recognized text result"
      aria-live="polite"
    >
      <div className="ocr-panel-header">
        <span className="ocr-panel-meta">
          {result.isClear
            ? `${getLanguageLabel(result.language)} • ${result.confidence}% confidence`
            : 'Low clarity'}
        </span>

        <div className="ocr-panel-actions">
          {result.isClear && (
            <button
              type="button"
              className="btn-mini"
              aria-label="Read recognized text aloud again"
              onClick={() => onReadAgain(result)}
            >
              Read Again
            </button>
          )}
          <button
            type="button"
            className="btn-mini"
            aria-label="Dismiss recognized text"
            onClick={onClear}
          >
            Clear
          </button>
        </div>
      </div>

      <p className="ocr-panel-text">{result.text}</p>
    </section>
  );
}
