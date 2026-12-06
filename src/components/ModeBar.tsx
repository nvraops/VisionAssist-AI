import { useRef } from 'react';
import type { CameraFacingMode } from '../hooks/useCamera';
import type { OcrLanguage, OcrStatus } from '../hooks/useOcr';
import { vibrateIfEnabled } from '../lib/settings';
import { formatVideoTimestamp } from '../lib/videoResults';
import type { AppMode } from './StatusBanner';

export type InputSource = 'camera' | 'file';

interface ModeBarProps {
  source: InputSource;
  isRunning: boolean;
  isBusy: boolean;
  isCameraActive: boolean;
  isCameraStarting: boolean;
  facingMode: CameraFacingMode;
  mode: AppMode;
  ocrStatus: OcrStatus;
  ocrLanguage: OcrLanguage;
  isSpeaking: boolean;
  hasLastSpoken: boolean;
  vibrationEnabled: boolean;
  voiceSupported: boolean;
  isListening: boolean;
  isDescribing: boolean;
  isDescribeAvailable: boolean;
  fileName: string | null;
  isFileReady: boolean;
  isFilePlaying: boolean;
  isFileLooping: boolean;
  isFileSpeechEnabled: boolean;
  fileCurrentTime: number;
  fileDuration: number;
  onSourceChange: (source: InputSource) => void;
  onSwitchCameraFacing: () => void;
  onRepeatLast: () => void;
  onSelectVideoFile: (file: File | null) => void;
  onToggleFilePlayPause: () => void;
  onSeekFile: (seconds: number) => void;
  onToggleFileLoop: () => void;
  onToggleFileSpeech: () => void;
  onToggleRun: () => void;
  onStartOcrCamera: () => void;
  onStopCamera: () => void;
  onCaptureOcr: () => void;
  onStopSpeech: () => void;
  onChangeOcrLanguage: (lang: OcrLanguage) => void;
  onIdentifyColor: () => void;
  onIdentifyCurrency: () => void;
  onDescribeScene: () => void;
  onToggleVoice: () => void;
  onModeChange: (mode: AppMode) => void;
}

export function ModeBar({
  source,
  isRunning,
  isBusy,
  isCameraActive,
  isCameraStarting,
  facingMode,
  mode,
  ocrStatus,
  ocrLanguage,
  isSpeaking,
  hasLastSpoken,
  vibrationEnabled,
  voiceSupported,
  isListening,
  isDescribing,
  isDescribeAvailable,
  fileName,
  isFileReady,
  isFilePlaying,
  isFileLooping,
  isFileSpeechEnabled,
  fileCurrentTime,
  fileDuration,
  onSourceChange,
  onSwitchCameraFacing,
  onRepeatLast,
  onSelectVideoFile,
  onToggleFilePlayPause,
  onSeekFile,
  onToggleFileLoop,
  onToggleFileSpeech,
  onToggleRun,
  onStartOcrCamera,
  onStopCamera,
  onCaptureOcr,
  onStopSpeech,
  onChangeOcrLanguage,
  onIdentifyColor,
  onIdentifyCurrency,
  onDescribeScene,
  onToggleVoice,
  onModeChange,
}: ModeBarProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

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
      <div
        className="source-switch-group"
        role="group"
        aria-label="Video input source"
      >
        <button
          type="button"
          className={`btn btn-source ${source === 'camera' ? 'is-selected' : ''}`}
          aria-pressed={source === 'camera'}
          aria-label="Use live rear camera source"
          onClick={() => {
            if (source === 'camera') return;
            vibrateIfEnabled(vibrationEnabled, 20);
            onSourceChange('camera');
          }}
        >
          Camera
        </button>

        <button
          type="button"
          className={`btn btn-source ${source === 'file' ? 'is-selected' : ''}`}
          aria-pressed={source === 'file'}
          aria-label="Use local video file source"
          onClick={() => {
            if (source === 'file') return;
            vibrateIfEnabled(vibrationEnabled, 20);
            onSourceChange('file');
          }}
        >
          Video File
        </button>
      </div>

      {source === 'file' ? (
        <>
          <input
            ref={fileInputRef}
            type="file"
            accept="video/*"
            className="visually-hidden"
            aria-label="Choose local video file"
            onChange={(event) => {
              const chosen = event.target.files?.[0] ?? null;
              onSelectVideoFile(chosen);
              event.target.value = '';
            }}
          />

          <button
            type="button"
            className="btn btn-run btn-primary"
            aria-label={
              fileName
                ? `Choose another video file. Currently loaded: ${fileName}`
                : 'Choose local video file'
            }
            onClick={() => {
              fileInputRef.current?.click();
            }}
          >
            {fileName ? `Change Video (${fileName})` : 'Choose Video File'}
          </button>

          {isFileReady && (
            <>
              <div className="video-seek-row">
                <span className="video-time" aria-hidden="true">
                  {formatVideoTimestamp(fileCurrentTime)}
                </span>
                <input
                  type="range"
                  className="video-seek-slider"
                  min={0}
                  max={fileDuration > 0 ? fileDuration : 0}
                  step={0.1}
                  value={Math.min(fileCurrentTime, fileDuration || 0)}
                  aria-label="Seek video position"
                  aria-valuetext={`${formatVideoTimestamp(fileCurrentTime)} of ${formatVideoTimestamp(fileDuration)}`}
                  onChange={(event) => onSeekFile(Number(event.target.value))}
                />
                <span className="video-time" aria-hidden="true">
                  {formatVideoTimestamp(fileDuration)}
                </span>
              </div>

              <div className="ocr-secondary-row">
                <button
                  type="button"
                  className={`btn btn-secondary ${isFilePlaying ? 'btn-stop' : ''}`}
                  aria-pressed={isFilePlaying}
                  aria-label={isFilePlaying ? 'Pause video' : 'Play video'}
                  onClick={onToggleFilePlayPause}
                >
                  {isFilePlaying ? 'Pause' : 'Play'}
                </button>

                <button
                  type="button"
                  className={`btn btn-secondary ${isFileLooping ? 'btn-selected-alt' : ''}`}
                  aria-pressed={isFileLooping}
                  aria-label={`Loop video ${isFileLooping ? 'on' : 'off'}`}
                  onClick={onToggleFileLoop}
                >
                  {isFileLooping ? 'Loop: On' : 'Loop: Off'}
                </button>

                <button
                  type="button"
                  className={`btn btn-secondary ${isFileSpeechEnabled ? 'btn-selected-alt' : ''}`}
                  aria-pressed={isFileSpeechEnabled}
                  aria-label={`Clip speech ${isFileSpeechEnabled ? 'on' : 'off'}`}
                  onClick={onToggleFileSpeech}
                >
                  {isFileSpeechEnabled ? 'Speech: On' : 'Speech: Off'}
                </button>
              </div>
            </>
          )}
        </>
      ) : (
        <>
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

          {isCameraActive && (
            <div
              className="assist-tools-row"
              role="group"
              aria-label="Quick assist tools"
            >
              <button
                type="button"
                className="btn btn-assist"
                aria-label="Identify color in center of camera"
                onClick={() => {
                  vibrateIfEnabled(vibrationEnabled, 25);
                  onIdentifyColor();
                }}
              >
                Color
              </button>

              <button
                type="button"
                className="btn btn-assist"
                disabled={isOcrBusy || isDescribing}
                aria-label="Identify Indian rupee currency note"
                onClick={() => {
                  vibrateIfEnabled(vibrationEnabled, 30);
                  onIdentifyCurrency();
                }}
              >
                Rupee ₹
              </button>

              {isDescribeAvailable && (
                <button
                  type="button"
                  className="btn btn-assist"
                  disabled={isDescribing || isOcrBusy}
                  aria-label="Describe full scene using Vision AI"
                  onClick={() => {
                    vibrateIfEnabled(vibrationEnabled, 30);
                    onDescribeScene();
                  }}
                >
                  {isDescribing ? 'Describing…' : 'Describe'}
                </button>
              )}
            </div>
          )}

          <div
            className="camera-utility-row"
            role="group"
            aria-label="Speech repeat and camera lens controls"
          >
            <button
              type="button"
              className="btn btn-secondary"
              disabled={!hasLastSpoken}
              aria-label="Repeat last announcement"
              onClick={() => {
                vibrateIfEnabled(vibrationEnabled, 25);
                onRepeatLast();
              }}
            >
              Repeat Last
            </button>

            <button
              type="button"
              className="btn btn-secondary"
              disabled={isCameraStarting}
              aria-label={`Active camera lens is ${facingMode === 'environment' ? 'rear' : 'front'}. Tap to switch camera`}
              onClick={() => {
                vibrateIfEnabled(vibrationEnabled, 25);
                onSwitchCameraFacing();
              }}
            >
              {facingMode === 'environment' ? 'Cam: Rear' : 'Cam: Front'}
            </button>
          </div>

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
              {isListening
                ? 'Listening… Tap to Cancel'
                : 'Voice Command (Push to Talk)'}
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
        </>
      )}
    </nav>
  );
}
