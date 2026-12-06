import type { DetectorStatus } from '../hooks/useDetector';
import type { OcrLanguage, OcrStatus } from '../hooks/useOcr';
import type { InputSource } from './ModeBar';

export type AppMode = 'look-around' | 'visual-only' | 'read-text';

interface StatusBannerProps {
  source: InputSource;
  isFileReady: boolean;
  isFilePlaying: boolean;
  detectorStatus: DetectorStatus;
  loadingProgress: number;
  backend: string | null;
  fps: number;
  ocrStatus: OcrStatus;
  ocrProgress: number;
  ocrLanguage: OcrLanguage;
  isCameraActive: boolean;
  isCameraStarting: boolean;
  mode: AppMode;
  detectionCount: number;
  lastSpoken: string;
  error: string | null;
  isSettingsOpen: boolean;
  onToggleSettings: () => void;
  isDebugOpen: boolean;
  onToggleDebug: () => void;
  isGuideOpen: boolean;
  onOpenGuide: () => void;
  canInstall: boolean;
  onInstallApp: () => void;
}

export function StatusBanner({
  source,
  isFileReady,
  isFilePlaying,
  detectorStatus,
  loadingProgress,
  backend,
  fps,
  ocrStatus,
  ocrProgress,
  ocrLanguage,
  isCameraActive,
  isCameraStarting,
  mode,
  detectionCount,
  lastSpoken,
  error,
  isSettingsOpen,
  onToggleSettings,
  isDebugOpen,
  onToggleDebug,
  isGuideOpen,
  onOpenGuide,
  canInstall,
  onInstallApp,
}: StatusBannerProps) {
  let headline = 'Ready — Tap Start Camera';
  let stateKind: 'idle' | 'loading' | 'active' | 'error' = 'idle';
  let activeProgress: number | null = null;
  let progressLabel = 'Loading progress';

  if (error) {
    headline = error;
    stateKind = 'error';
  } else if (source === 'file') {
    if (detectorStatus === 'loading') {
      headline = `Loading object detection… ${loadingProgress}%`;
      stateKind = 'loading';
      activeProgress = loadingProgress;
      progressLabel = 'Object detection model loading progress';
    } else if (isFileReady) {
      const objLabel =
        detectionCount === 1 ? '1 object' : `${detectionCount} objects`;
      headline = `Video File • ${isFilePlaying ? 'Playing' : 'Paused'} • ${objLabel}`;
      stateKind = 'active';
    } else {
      headline = 'Video File — Choose a clip';
      stateKind = 'idle';
    }
  } else if (mode === 'read-text') {
    if (ocrStatus === 'loading') {
      const langWord = ocrLanguage === 'tam' ? 'Tamil text reader' : 'text reader';
      headline = `Loading ${langWord}… ${ocrProgress}%`;
      stateKind = 'loading';
      activeProgress = ocrProgress;
      progressLabel = 'Text reader loading progress';
    } else if (ocrStatus === 'recognizing') {
      headline = `Reading text… ${ocrProgress}%`;
      stateKind = 'loading';
      activeProgress = ocrProgress;
      progressLabel = 'Text recognition progress';
    } else if (isCameraStarting) {
      headline = 'Starting rear camera…';
      stateKind = 'loading';
    } else if (isCameraActive && ocrStatus === 'ready') {
      headline = 'Read Text • Tap Capture to read';
      stateKind = 'active';
    } else {
      headline = 'Read Text — Tap Start Camera';
      stateKind = 'idle';
    }
  } else if (detectorStatus === 'loading') {
    headline = `Loading object detection… ${loadingProgress}%`;
    stateKind = 'loading';
    activeProgress = loadingProgress;
    progressLabel = 'Object detection model loading progress';
  } else if (isCameraStarting) {
    headline = 'Starting rear camera…';
    stateKind = 'loading';
  } else if (isCameraActive && detectorStatus === 'ready') {
    const modeLabel = mode === 'look-around' ? 'Look Around' : 'Visual Only';
    const objLabel =
      detectionCount === 1 ? '1 object' : `${detectionCount} objects`;
    headline = `${modeLabel} • ${objLabel}`;
    stateKind = 'active';
  }

  return (
    <header className={`status-banner status-${stateKind}`}>
      <div className="status-top-row">
        <div
          className="status-headline"
          role="status"
          aria-live="polite"
          aria-atomic="true"
        >
          {headline}
        </div>

        <div className="status-right">
          {source === 'camera' && mode === 'read-text' ? (
            <div className="status-metrics" aria-label="OCR language">
              <span>OCR: {ocrLanguage.toUpperCase()}</span>
            </div>
          ) : (
            backend &&
            detectorStatus === 'ready' && (
              <div className="status-metrics" aria-label="Performance metrics">
                <span>{backend.toUpperCase()}</span>
                {(source === 'file' ? isFilePlaying : isCameraActive) && (
                  <span>{fps.toFixed(1)} FPS</span>
                )}
              </div>
            )
          )}

          {canInstall && (
            <button
              type="button"
              className="btn-debug btn-install"
              aria-label="Install VisionAssist Lite app"
              onClick={onInstallApp}
            >
              Install App
            </button>
          )}

          <button
            type="button"
            className={`btn-debug ${isGuideOpen ? 'is-open' : ''}`}
            aria-expanded={isGuideOpen}
            aria-label="Open how to use guide"
            onClick={onOpenGuide}
          >
            Guide
          </button>

          <button
            type="button"
            className={`btn-debug ${isSettingsOpen ? 'is-open' : ''}`}
            aria-expanded={isSettingsOpen}
            aria-controls="settings-panel"
            aria-label={isSettingsOpen ? 'Hide settings' : 'Show settings'}
            onClick={onToggleSettings}
          >
            Settings
          </button>

          <button
            type="button"
            className={`btn-debug ${isDebugOpen ? 'is-open' : ''}`}
            aria-expanded={isDebugOpen}
            aria-controls="debug-panel"
            aria-label={isDebugOpen ? 'Hide debug log' : 'Show debug log'}
            onClick={onToggleDebug}
          >
            Debug
          </button>
        </div>
      </div>

      {activeProgress !== null && (
        <div
          className="progress-track"
          role="progressbar"
          aria-label={progressLabel}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={activeProgress}
        >
          <div
            className="progress-fill"
            style={{ width: `${activeProgress}%` }}
          />
        </div>
      )}

      <div className="status-spoken" aria-live="off">
        <span className="status-spoken-label">Voice:</span>{' '}
        <span>{lastSpoken || 'No announcements yet'}</span>
      </div>
    </header>
  );
}
