import type { OcrLanguage, OcrStatus } from '../hooks/useOcr';
import { vibrateIfEnabled } from '../lib/settings';
import type { AppMode } from './StatusBanner';

interface ModeBarProps {
  isRunning: boolean;
  isBusy: boolean;
  isCameraActive: boolean;
  isCameraStarting: boolean;
  mode: AppMode;
  ocrStatus: OcrStatus;
  ocrLanguage: OcrLanguage;
  isSpeaking: boolean;
  vibrationEnabled: boolean;
  voiceSupported: boolean;
  isListening: boolean;
  onToggleRun: () => void;
  onStartOcrCamera: () => void;
  onStopCamera: () => void;
  onCaptureOcr: () => void;
  onStopSpeech: () => void;
  onChangeOcrLanguage: (lang: OcrLanguage) => void;
  onToggleVoice: () => void;
  onModeChange: (mode: AppMode) => void;
}

export function ModeBar({
  isRunning,
  isBusy,
  isCameraActive,
  isCameraStarting,
  mode,
  ocrStatus,
  ocrLanguage,
  isSpeaking,
  vibrationEnabled,
  voiceSupported,
  isListening,
  onToggleRun,
  onStartOcrCamera,
  onStopCamera,
  onCaptureOcr,
  onStopSpeech,
  onChangeOcrLanguage,
  onToggleVoice,
  onModeChange,
}: ModeBarProps) {
  const handleRunClick = () => {
    vibrateIfEnabled(vibrationEnabled, 40);
    onToggleRun();
  };

  const handleModeClick = (nextMode: AppMode) => {
    if (nextMode === mode) return;
    vibrateIfEnabled(vibrationEnabled, 25);
    onModeChange(nextMode);
  };

  const isOcrBusy = ocrStatus === 'loading' || ocrStatus === 'recognizing';
  const nextLanguage: OcrLanguage = ocrLanguage === 'eng' ? 'tam' : 'eng';

  return (
    <nav className="mode-bar" aria-label="VisionAssist controls">
      {mode === 'read-text' ? (
        <>
          {!isCameraActive ? (
            <button
              type="button"
              className="btn btn-run btn-primary"
              onClick={() => {
                vibrateIfEnabled(vibrationEnabled, 40);
                onStartOcrCamera();
              }}
              disabled={isCameraStarting || ocrStatus === 'loading'}
              aria-label="Start camera and text reader"
            >
              {isCameraStarting
                ? 'Starting Camera…'
                : ocrStatus === 'loading'
                  ? 'Loading Reader…'
                  : 'Start Camera to Read Text'}
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-run btn-primary"
              onClick={() => {
                vibrateIfEnabled(vibrationEnabled, 45);
                onCaptureOcr();
              }}
              disabled={isOcrBusy}
              aria-label="Capture frame and read text aloud"
            >
              {ocrStatus === 'loading'
                ? 'Loading Reader…'
                : ocrStatus === 'recognizing'
                  ? 'Reading Text…'
                  : 'Capture & Read Text'}
            </button>
          )}

          <div className="ocr-secondary-row">
            <button
              type="button"
              className={`btn btn-secondary ${isSpeaking ? 'btn-stop' : ''}`}
              onClick={() => {
                vibrateIfEnabled(vibrationEnabled, 30);
                onStopSpeech();
              }}
              aria-label="Stop speech"
            >
              Stop Speech
            </button>

            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                vibrateIfEnabled(vibrationEnabled, 25);
                onChangeOcrLanguage(nextLanguage);
              }}
              disabled={isOcrBusy}
              aria-label={`OCR language is ${ocrLanguage === 'eng' ? 'English' : 'Tamil'}. Tap to switch to ${nextLanguage === 'eng' ? 'English' : 'Tamil'}`}
            >
              {ocrLanguage === 'eng' ? 'Lang: English' : 'Lang: தமிழ் (Tam)'}
            </button>

            {isCameraActive && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  vibrateIfEnabled(vibrationEnabled, 25);
                  onStopCamera();
                }}
                disabled={ocrStatus === 'recognizing'}
                aria-label="Stop camera"
              >
                Stop Cam
              </button>
            )}
          </div>
        </>
      ) : (
        <button
          type="button"
          className={`btn btn-run ${isRunning ? 'btn-stop' : 'btn-primary'}`}
          onClick={handleRunClick}
          disabled={isBusy}
          aria-pressed={isRunning}
          aria-label={
            isBusy
              ? 'Starting camera and loading object detection model'
              : isRunning
                ? 'Stop camera and object detection'
                : 'Start camera and object detection'
          }
        >
          {isBusy
            ? 'Starting…'
            : isRunning
              ? 'Stop Detection'
              : 'Start Look Around'}
        </button>
      )}

      {voiceSupported && (
        <button
          type="button"
          className={`btn btn-voice ${isListening ? 'is-listening' : ''}`}
          aria-pressed={isListening}
          aria-label={
            isListening
              ? 'Listening for voice command. Tap to cancel'
              : 'Voice command push to talk. Say look around, read, capture, stop, English, or Tamil'
          }
          onClick={() => {
            vibrateIfEnabled(vibrationEnabled, 30);
            onToggleVoice();
          }}
        >
          {isListening ? 'Listening… Tap to Cancel' : 'Voice Command (Push to Talk)'}
        </button>
      )}

      <div
        className="mode-switch-group"
        role="group"
        aria-label="Operating mode switch"
      >
        <button
          type="button"
          className={`btn btn-mode ${mode === 'look-around' ? 'is-selected' : ''}`}
          aria-pressed={mode === 'look-around'}
          aria-label="Look Around mode with spoken object announcements"
          onClick={() => handleModeClick('look-around')}
        >
          Look Around
        </button>

        <button
          type="button"
          className={`btn btn-mode ${mode === 'visual-only' ? 'is-selected' : ''}`}
          aria-pressed={mode === 'visual-only'}
          aria-label="Visual Only mode without spoken announcements"
          onClick={() => handleModeClick('visual-only')}
        >
          Visual Only
        </button>

        <button
          type="button"
          className={`btn btn-mode ${mode === 'read-text' ? 'is-selected' : ''}`}
          aria-pressed={mode === 'read-text'}
          aria-label="Read Text OCR mode"
          onClick={() => handleModeClick('read-text')}
        >
          Read Text
        </button>
      </div>
    </nav>
  );
}
