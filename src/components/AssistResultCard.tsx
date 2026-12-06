export interface AssistBannerData {
  kind: 'color' | 'currency' | 'scene';
  title: string;
  text: string;
  swatchHex?: string;
}

interface AssistResultCardProps {
  result: AssistBannerData;
  onReadAgain: (text: string) => void;
  onClear: () => void;
}

export function AssistResultCard({
  result,
  onReadAgain,
  onClear,
}: AssistResultCardProps) {
  return (
    <section
      className="ocr-panel"
      aria-label={`${result.title} result`}
      aria-live="polite"
    >
      <div className="ocr-panel-header">
        <span className="ocr-panel-meta assist-meta">
          {result.swatchHex && (
            <span
              className="color-swatch"
              style={{ backgroundColor: result.swatchHex }}
              aria-hidden="true"
            />
          )}
          {result.title}
        </span>

        <div className="ocr-panel-actions">
          <button
            type="button"
            className="btn-mini"
            aria-label={`Read ${result.title} result aloud again`}
            onClick={() => onReadAgain(result.text)}
          >
            Read Again
          </button>
          <button
            type="button"
            className="btn-mini"
            aria-label={`Dismiss ${result.title} result`}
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
