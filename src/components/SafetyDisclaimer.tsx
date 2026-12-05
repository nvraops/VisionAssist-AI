import { useEffect, useRef } from 'react';
import { vibrateIfEnabled } from '../lib/settings';

interface SafetyDisclaimerProps {
  vibrationEnabled: boolean;
  onAccept: () => void;
  onReadAloud: (text: string) => void;
}

export const DISCLAIMER_TEXT =
  'Assistive aid only. VisionAssist Lite is an experimental object-detection tool and is not a replacement for a white cane, guide dog, or human assistance. Do not rely on it for traffic crossings, stairs, drop-offs, or safety-critical navigation.';

export function SafetyDisclaimer({
  vibrationEnabled,
  onAccept,
  onReadAloud,
}: SafetyDisclaimerProps) {
  const readButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    readButtonRef.current?.focus();
  }, []);

  const handleAccept = () => {
    vibrateIfEnabled(vibrationEnabled, 35);
    onAccept();
  };

  return (
    <div
      className="disclaimer-backdrop"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="disclaimer-title"
      aria-describedby="disclaimer-body"
    >
      <div className="disclaimer-card">
        <p className="disclaimer-badge">SAFETY NOTICE</p>
        <h1 id="disclaimer-title" className="disclaimer-title">
          Assistive Aid Only
        </h1>
        <p id="disclaimer-body" className="disclaimer-body">
          {DISCLAIMER_TEXT}
        </p>

        <div className="disclaimer-actions">
          <button
            ref={readButtonRef}
            type="button"
            className="btn btn-secondary"
            aria-label="Read safety disclaimer aloud"
            onClick={() => {
              vibrateIfEnabled(vibrationEnabled, 20);
              onReadAloud(DISCLAIMER_TEXT);
            }}
          >
            Read Disclaimer Aloud
          </button>

          <button
            type="button"
            className="btn btn-primary"
            aria-label="I understand the safety disclaimer, continue to VisionAssist Lite"
            onClick={handleAccept}
          >
            I Understand — Continue
          </button>
        </div>
      </div>
    </div>
  );
}
