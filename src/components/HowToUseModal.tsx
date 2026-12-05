import { useEffect, useRef } from 'react';
import { vibrateIfEnabled } from '../lib/settings';
import { DISCLAIMER_TEXT } from './SafetyDisclaimer';

interface HowToUseModalProps {
  isOpen: boolean;
  vibrationEnabled: boolean;
  onClose: () => void;
  onReadAloud: (text: string) => void;
}

const HOW_TO_USE_SPEECH = [
  'How to use VisionAssist Lite.',
  'Look Around mode uses your rear camera to announce newly appeared objects with left, center, or right and near or far cues. Very close objects straight ahead trigger a vibration and alert.',
  'Visual Only mode keeps the camera and boxes on screen with voice announcements muted.',
  'Read Text mode captures printed text in English or Tamil and reads it aloud. Tap Stop Speech anytime to silence playback.',
  'Where supported, tap Voice Command and say look around, read, capture, stop, English, or Tamil.',
  'Privacy: your camera feed is processed locally on your device and is never uploaded.',
  DISCLAIMER_TEXT,
].join(' ');

export function HowToUseModal({
  isOpen,
  vibrationEnabled,
  onClose,
  onReadAloud,
}: HowToUseModalProps) {
  const readButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const previousFocus = document.activeElement as HTMLElement | null;
    readButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      previousFocus?.focus?.();
    };
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  return (
    <div
      className="disclaimer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="guide-title"
      aria-describedby="guide-body"
    >
      <div className="disclaimer-card guide-card">
        <p className="disclaimer-badge">USER GUIDE</p>
        <h2 id="guide-title" className="disclaimer-title">
          How to Use VisionAssist Lite
        </h2>

        <div id="guide-body" className="guide-body">
          <ul>
            <li>
              <strong>Look Around:</strong> Tap Start Look Around and point the
              rear camera ahead. Newly appeared objects are announced with
              left/center/right and near/far cues. Objects very close ahead
              trigger an alert and vibration.
            </li>
            <li>
              <strong>Visual Only:</strong> Keeps bounding boxes on screen with
              voice announcements muted.
            </li>
            <li>
              <strong>Read Text (OCR):</strong> Switch to Read Text, choose
              English or Tamil, point at text, and tap Capture &amp; Read Text.
              Tap Stop Speech anytime to cancel playback.
            </li>
            <li>
              <strong>Voice Commands (if supported):</strong> Tap Voice Command
              and say &ldquo;look around&rdquo;, &ldquo;read&rdquo;,
              &ldquo;capture&rdquo;, &ldquo;stop&rdquo;, &ldquo;English&rdquo;,
              or &ldquo;Tamil&rdquo;.
            </li>
          </ul>
          <p className="guide-disclaimer">
            <strong>Privacy:</strong> Your camera feed is processed locally on
            this device and is never uploaded.
          </p>
          <p className="guide-disclaimer">{DISCLAIMER_TEXT}</p>
        </div>

        <div className="disclaimer-actions">
          <button
            ref={readButtonRef}
            type="button"
            className="btn btn-secondary"
            aria-label="Read how to use guide aloud"
            onClick={() => {
              vibrateIfEnabled(vibrationEnabled, 20);
              onReadAloud(HOW_TO_USE_SPEECH);
            }}
          >
            Read Guide Aloud
          </button>

          <button
            type="button"
            className="btn btn-primary"
            aria-label="Close how to use guide"
            onClick={() => {
              vibrateIfEnabled(vibrationEnabled, 25);
              onClose();
            }}
          >
            Close Guide
          </button>
        </div>
      </div>
    </div>
  );
}
