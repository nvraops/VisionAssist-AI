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
  'Look Around mode uses your rear camera by default to announce newly appeared objects with left, center, or right and near or far cues. Very close objects straight ahead trigger a vibration and alert.',
  'Use Cam Rear or Front to switch lenses, and Repeat Last anytime to replay the last spoken announcement.',
  'Visual Only mode keeps the camera and boxes on screen with voice announcements muted.',
  'Read Text mode captures printed text in English or Tamil and reads it aloud. Tap Stop Speech anytime to silence playback.',
  'When the camera is active, you can also tap Color or Rupee for color naming and Indian rupee note checks, and Describe if enabled on your server.',
  'Open Settings to switch speech speed, vibration, or English, Hindi, and Tamil spoken output.',
  'Video File mode lets you test object detection on a local video clip from your device without uploading it. Speech is off by default and obstacle alerts are disabled for clips.',
  'Privacy: Look Around, OCR, Color, Rupee, and Video File detection run locally on your device. Only the optional Describe button sends a single photo to the server if enabled.',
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
              &ldquo;Tamil&rdquo;, &ldquo;color&rdquo;, &ldquo;rupee&rdquo;, or
              &ldquo;describe&rdquo;.
            </li>
            <li>
              <strong>Quick Tools, Lens Switch &amp; Repeat Last:</strong> Tap{' '}
              <strong>Cam: Rear / Front</strong> to switch lenses, or{' '}
              <strong>Repeat Last</strong> to replay the last spoken message.
              While the camera is active, tap <strong>Color</strong> or{' '}
              <strong>Rupee ₹</strong> (and <strong>Describe</strong> if enabled
              on the server). Open <strong>Settings</strong> to switch spoken
              output between English, Hindi, and Tamil.
            </li>
            <li>
              <strong>Video File Mode:</strong> Switch the source to{' '}
              <strong>Video File</strong> to choose a local clip from your
              device and inspect timestamped object detections with play, pause,
              seek, loop, optional speech, and copy results.
            </li>
          </ul>
          <p className="guide-disclaimer">
            <strong>Privacy:</strong> Look Around, OCR, Color, Rupee, and Video
            File detection run locally on your device (videos are never
            uploaded). Only tapping <strong>Describe</strong> sends a single
            snapshot to the Vision AI server (requires internet).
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
