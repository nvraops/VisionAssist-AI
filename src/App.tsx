import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera } from './components/Camera';
import { DebugPanel } from './components/DebugPanel';
import { HowToUseModal } from './components/HowToUseModal';
import { ModeBar } from './components/ModeBar';
import { OcrPanel } from './components/OcrPanel';
import { SafetyDisclaimer } from './components/SafetyDisclaimer';
import { SettingsPanel } from './components/SettingsPanel';
import { type AppMode, StatusBanner } from './components/StatusBanner';
import { useCamera } from './hooks/useCamera';
import { useDetector } from './hooks/useDetector';
import { useInstallPrompt } from './hooks/useInstallPrompt';
import { type OcrLanguage, type OcrResult, useOcr } from './hooks/useOcr';
import { usePwaUpdate } from './hooks/usePwaUpdate';
import { useSpeech } from './hooks/useSpeech';
import { useVoiceCommands } from './hooks/useVoiceCommands';
import {
  AnnouncementTracker,
  OBSTACLE_ALERT_COOLDOWN_MS,
  ObstacleAlertTracker,
} from './lib/announce';
import { logDebugEvent } from './lib/debugLog';
import {
  type AppSettings,
  loadSettings,
  saveSettings,
  SPEECH_RATE_VALUES,
  type SpeechRatePreset,
  vibrateIfEnabled,
} from './lib/settings';
import { findObstacleAhead, type SpatialDetection } from './lib/spatial';
import type { VoiceCommand } from './lib/voiceCommands';
import './App.css';

const DISCLAIMER_STORAGE_KEY = 'visionassist_disclaimer_accepted';

function readDisclaimerAccepted(): boolean {
  try {
    return window.localStorage.getItem(DISCLAIMER_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function getSpeechLang(ocrLanguage: OcrLanguage): string {
  return ocrLanguage === 'tam' ? 'ta-IN' : 'en-US';
}

export function App() {
  const [disclaimerAccepted, setDisclaimerAccepted] = useState<boolean>(
    readDisclaimerAccepted,
  );
  const [mode, setMode] = useState<AppMode>('look-around');
  const [isDetectingDesired, setIsDetectingDesired] = useState(false);
  const [isDebugOpen, setIsDebugOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  const [settings, setSettings] = useState<AppSettings>(loadSettings);

  const announcementTrackerRef = useRef(
    new AnnouncementTracker({ cooldownMs: 5000 }),
  );
  const obstacleTrackerRef = useRef(
    new ObstacleAlertTracker(OBSTACLE_ALERT_COOLDOWN_MS),
  );

  const speech = useSpeech({
    defaultRate: SPEECH_RATE_VALUES[settings.speechRate],
  });
  const camera = useCamera();
  const install = useInstallPrompt();
  const pwaUpdate = usePwaUpdate({
    onUpdateAvailable: () => {
      speech.speak('Update available, tap to refresh', {
        interrupt: true,
        force: true,
      });
    },
  });

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (isSettingsOpen) {
        setIsSettingsOpen(false);
      } else if (isDebugOpen) {
        setIsDebugOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isDebugOpen, isSettingsOpen]);

  const handleDetectorProgressSpeak = useCallback(
    (pct: number) => {
      if (mode !== 'look-around') return;
      speech.speak(`Loading object detection, ${pct} percent`, {
        interrupt: true,
      });
    },
    [mode, speech],
  );

  const handleOcrProgressSpeak = useCallback(
    (pct: number, lang: OcrLanguage) => {
      const label =
        lang === 'tam' ? 'Loading Tamil text reader' : 'Loading text reader';
      speech.speak(`${label}, ${pct} percent`, {
        interrupt: true,
        force: true,
      });
    },
    [speech],
  );

  const ocr = useOcr({
    onProgressSpeak: handleOcrProgressSpeak,
  });

  const handleDetections = useCallback(
    (detections: SpatialDetection[], frameWidth: number) => {
      if (mode !== 'look-around') return;

      const obstacle = findObstacleAhead(detections, frameWidth);
      if (obstacle && obstacleTrackerRef.current.shouldAlert(true)) {
        vibrateIfEnabled(settings.vibrationEnabled, [120, 60, 120]);
        speech.speak('Object very close ahead', { interrupt: true });
        logDebugEvent(
          'obstacle',
          `Alert: ${obstacle.label} (${Math.round(obstacle.areaRatio * 100)}% frame)`,
        );
        return;
      }

      const phrases = announcementTrackerRef.current.evaluate(detections);
      if (phrases.length > 0) {
        speech.speak(phrases.join('. '));
      }
    },
    [mode, settings.vibrationEnabled, speech],
  );

  // Keep object detection paused while in Read Text mode or while OCR is running.
  const detectorEnabled =
    isDetectingDesired &&
    camera.isActive &&
    mode !== 'read-text' &&
    !ocr.isRecognizing;

  const detector = useDetector({
    videoRef: camera.videoRef,
    enabled: detectorEnabled,
    intervalMs: 250,
    minScore: 0.5,
    onProgressSpeak: handleDetectorProgressSpeak,
    onDetections: handleDetections,
  });

  const handleAcceptDisclaimer = useCallback(() => {
    try {
      window.localStorage.setItem(DISCLAIMER_STORAGE_KEY, 'true');
    } catch {
      // Ignore storage failures in private browsing.
    }
    setDisclaimerAccepted(true);
    speech.speak(
      'Safety disclaimer accepted. Tap Start Look Around to begin.',
      { interrupt: true },
    );
  }, [speech]);

  const handleReadDisclaimer = useCallback(
    (text: string) => {
      speech.speak(text, { interrupt: true, force: true });
    },
    [speech],
  );

  const handleToggleRun = useCallback(async () => {
    const currentlyRunning =
      isDetectingDesired || camera.isActive || camera.isStarting;

    if (currentlyRunning) {
      setIsDetectingDesired(false);
      camera.stopCamera();
      announcementTrackerRef.current.reset();
      obstacleTrackerRef.current.reset();
      if (mode === 'look-around') {
        speech.speak('Detection stopped.', { interrupt: true });
      }
      return;
    }

    setIsDetectingDesired(true);
    announcementTrackerRef.current.reset();
    obstacleTrackerRef.current.reset();

    if (mode === 'look-around') {
      const startMsg =
        detector.status === 'ready'
          ? 'Starting camera.'
          : 'Starting camera and loading object detection.';
      speech.speak(startMsg, { interrupt: true });
    }

    const [cameraOk, modelOk] = await Promise.all([
      camera.startCamera(),
      detector.loadModel(),
    ]);

    if (!cameraOk || !modelOk) {
      setIsDetectingDesired(false);
      if (!cameraOk) {
        camera.stopCamera();
        if (mode === 'look-around') {
          speech.speak('Camera could not be started. Check permissions.', {
            interrupt: true,
          });
        }
      } else if (!modelOk) {
        camera.stopCamera();
        if (mode === 'look-around') {
          speech.speak('Failed to load object detection model.', {
            interrupt: true,
          });
        }
      }
      return;
    }

    if (mode === 'look-around') {
      speech.speak('Object detection ready.', { interrupt: true });
    }
  }, [camera, detector, isDetectingDesired, mode, speech]);

  const handleStartOcrCamera = useCallback(async () => {
    const alreadyReady = ocr.status === 'ready';
    speech.speak(
      alreadyReady
        ? 'Starting camera for Read Text.'
        : 'Starting camera and loading text reader.',
      { interrupt: true, force: true },
    );

    const [cameraOk, ocrOk] = await Promise.all([
      camera.startCamera(),
      ocr.loadOcr(),
    ]);

    if (!cameraOk) {
      camera.stopCamera();
      speech.speak('Camera could not be started. Check permissions.', {
        interrupt: true,
        force: true,
      });
      return;
    }

    if (!ocrOk) {
      speech.speak('Failed to load text reader.', {
        interrupt: true,
        force: true,
      });
      return;
    }

    speech.speak('Text reader ready. Tap Capture to read text.', {
      interrupt: true,
      force: true,
    });
  }, [camera, ocr, speech]);

  const handleStopOcrCamera = useCallback(() => {
    setIsDetectingDesired(false);
    camera.stopCamera();
    speech.speak('Camera stopped.', { interrupt: true, force: true });
  }, [camera, speech]);

  const handleCaptureOcr = useCallback(async () => {
    speech.speak('Reading text.', { interrupt: true, force: true });
    const result = await ocr.recognizeFrame(camera.videoRef.current);
    if (!result) {
      speech.speak('Unable to read text from camera.', {
        interrupt: true,
        force: true,
      });
      return;
    }

    speech.speak(result.text, {
      interrupt: true,
      force: true,
      lang: result.isClear ? getSpeechLang(result.language) : 'en-US',
    });
  }, [camera.videoRef, ocr, speech]);

  const handleReadOcrAgain = useCallback(
    (result: OcrResult) => {
      speech.speak(result.text, {
        interrupt: true,
        force: true,
        lang: result.isClear ? getSpeechLang(result.language) : 'en-US',
      });
    },
    [speech],
  );

  const handleChangeOcrLanguage = useCallback(
    async (nextLang: OcrLanguage) => {
      const label = nextLang === 'tam' ? 'Tamil' : 'English';
      speech.speak(`Switching OCR language to ${label}.`, {
        interrupt: true,
        force: true,
      });

      const ok = await ocr.setLanguage(nextLang);
      if (ok) {
        speech.speak(`${label} text reader ready.`, {
          interrupt: true,
          force: true,
        });
      } else {
        speech.speak(`Failed to load ${label} text reader.`, {
          interrupt: true,
          force: true,
        });
      }
    },
    [ocr, speech],
  );

  const handleStopSpeech = useCallback(() => {
    speech.stop();
  }, [speech]);

  const handleModeChange = useCallback(
    async (nextMode: AppMode) => {
      setMode(nextMode);
      announcementTrackerRef.current.reset();
      obstacleTrackerRef.current.reset();

      if (nextMode === 'visual-only') {
        speech.speak('Visual only mode. Voice announcements muted.', {
          interrupt: true,
          force: true,
        });
        return;
      }

      if (nextMode === 'read-text') {
        speech.setIsMuted(false);
        const alreadyReady = ocr.status === 'ready';
        speech.speak(
          alreadyReady
            ? 'Read Text mode ready. Tap Capture to read text.'
            : 'Read Text mode. Loading text reader.',
          { interrupt: true, force: true },
        );

        if (!alreadyReady) {
          const ok = await ocr.loadOcr();
          if (ok) {
            speech.speak(
              camera.isActive
                ? 'Text reader ready. Tap Capture to read text.'
                : 'Text reader ready. Start camera to read text.',
              { interrupt: true, force: true },
            );
          } else {
            speech.speak('Failed to load text reader.', {
              interrupt: true,
              force: true,
            });
          }
        }
        return;
      }

      speech.setIsMuted(false);
      speech.speak('Look around mode. Voice announcements active.', {
        interrupt: true,
      });
    },
    [camera.isActive, ocr, speech],
  );

  const handleChangeSpeechRate = useCallback(
    (nextRate: SpeechRatePreset) => {
      setSettings((prev) => {
        const updated: AppSettings = { ...prev, speechRate: nextRate };
        saveSettings(updated);
        return updated;
      });
      vibrateIfEnabled(settings.vibrationEnabled, 20);
      logDebugEvent('settings', `Speech rate set to ${nextRate}`);
      speech.speak(`Speech rate ${nextRate}.`, {
        interrupt: true,
        force: true,
        rate: SPEECH_RATE_VALUES[nextRate],
      });
    },
    [settings.vibrationEnabled, speech],
  );

  const handleToggleVibration = useCallback(() => {
    setSettings((prev) => {
      const nextEnabled = !prev.vibrationEnabled;
      const updated: AppSettings = { ...prev, vibrationEnabled: nextEnabled };
      saveSettings(updated);
      if (nextEnabled) {
        vibrateIfEnabled(true, 35);
      }
      logDebugEvent(
        'settings',
        `Vibration ${nextEnabled ? 'enabled' : 'disabled'}`,
      );
      speech.speak(`Vibration ${nextEnabled ? 'on' : 'off'}.`, {
        interrupt: true,
        force: true,
      });
      return updated;
    });
  }, [speech]);

  const handleVoiceCommand = useCallback(
    async (command: VoiceCommand) => {
      switch (command) {
        case 'look-around':
          if (mode !== 'look-around') {
            await handleModeChange('look-around');
          }
          if (!isDetectingDesired && !camera.isActive && !camera.isStarting) {
            await handleToggleRun();
          }
          break;
        case 'read':
          if (mode !== 'read-text') {
            await handleModeChange('read-text');
          }
          if (!camera.isActive && !camera.isStarting) {
            await handleStartOcrCamera();
          }
          break;
        case 'capture':
          if (mode !== 'read-text') {
            await handleModeChange('read-text');
          }
          if (camera.isActive) {
            await handleCaptureOcr();
          } else if (!camera.isStarting) {
            await handleStartOcrCamera();
          }
          break;
        case 'stop':
          speech.stop();
          if (mode !== 'read-text' && (isDetectingDesired || camera.isActive)) {
            setIsDetectingDesired(false);
            camera.stopCamera();
            announcementTrackerRef.current.reset();
            obstacleTrackerRef.current.reset();
          }
          break;
        case 'english':
          if (mode !== 'read-text') {
            setMode('read-text');
          }
          await handleChangeOcrLanguage('eng');
          break;
        case 'tamil':
          if (mode !== 'read-text') {
            setMode('read-text');
          }
          await handleChangeOcrLanguage('tam');
          break;
      }
    },
    [
      camera,
      handleCaptureOcr,
      handleChangeOcrLanguage,
      handleModeChange,
      handleStartOcrCamera,
      handleToggleRun,
      isDetectingDesired,
      mode,
      speech,
    ],
  );

  const voice = useVoiceCommands({
    onBeforeListen: () => {
      speech.stop();
    },
    onCommand: (command) => {
      void handleVoiceCommand(command);
    },
    onUnrecognized: () => {
      speech.speak(
        'Command not recognized. Say look around, read, capture, stop, English, or Tamil.',
        { interrupt: true, force: true },
      );
    },
  });

  const isRunning = isDetectingDesired && camera.isActive;
  const isBusy =
    camera.isStarting ||
    (isDetectingDesired && detector.status === 'loading');
  const combinedError =
    camera.error || (mode === 'read-text' ? ocr.error : detector.error);

  const placeholderHint =
    mode === 'read-text'
      ? 'Tap Start Camera to Read Text below, then point at printed text and tap Capture.'
      : 'Tap the large Start Look Around button below to begin detecting objects around you.';

  const hasBlockingModal = !disclaimerAccepted || isGuideOpen;

  return (
    <>
      {!disclaimerAccepted && (
        <SafetyDisclaimer
          vibrationEnabled={settings.vibrationEnabled}
          onAccept={handleAcceptDisclaimer}
          onReadAloud={handleReadDisclaimer}
        />
      )}

      <HowToUseModal
        isOpen={isGuideOpen}
        vibrationEnabled={settings.vibrationEnabled}
        onClose={() => setIsGuideOpen(false)}
        onReadAloud={(text) => speech.speak(text, { interrupt: true, force: true })}
      />

      <div
        className="app-shell"
        inert={hasBlockingModal}
        aria-hidden={hasBlockingModal}
      >
        <StatusBanner
          detectorStatus={detector.status}
          loadingProgress={detector.progress}
          backend={detector.backend}
          fps={detector.fps}
          ocrStatus={ocr.status}
          ocrProgress={ocr.progress}
          ocrLanguage={ocr.language}
          isCameraActive={camera.isActive}
          isCameraStarting={camera.isStarting}
          mode={mode}
          detectionCount={detector.detections.length}
          lastSpoken={speech.lastSpoken}
          error={combinedError}
          isSettingsOpen={isSettingsOpen}
          onToggleSettings={() => {
            vibrateIfEnabled(settings.vibrationEnabled, 20);
            setIsSettingsOpen((prev) => {
              const next = !prev;
              if (next) setIsDebugOpen(false);
              return next;
            });
          }}
          isDebugOpen={isDebugOpen}
          onToggleDebug={() => {
            vibrateIfEnabled(settings.vibrationEnabled, 20);
            setIsDebugOpen((prev) => {
              const next = !prev;
              if (next) setIsSettingsOpen(false);
              return next;
            });
          }}
          isGuideOpen={isGuideOpen}
          onOpenGuide={() => {
            vibrateIfEnabled(settings.vibrationEnabled, 20);
            setIsGuideOpen(true);
          }}
          canInstall={install.canInstall}
          onInstallApp={() => {
            vibrateIfEnabled(settings.vibrationEnabled, 25);
            void install.promptInstall();
          }}
        />

        {pwaUpdate.needRefresh && (
          <div className="update-banner" role="status" aria-live="polite">
            <button
              type="button"
              className="btn btn-update"
              aria-label="Update available, tap to refresh"
              onClick={() => {
                vibrateIfEnabled(settings.vibrationEnabled, 30);
                void pwaUpdate.applyUpdate();
              }}
            >
              Update available — Tap to refresh
            </button>
          </div>
        )}

        <SettingsPanel
          isOpen={isSettingsOpen}
          settings={settings}
          onChangeSpeechRate={handleChangeSpeechRate}
          onToggleVibration={handleToggleVibration}
          onClose={() => setIsSettingsOpen(false)}
        />

        <DebugPanel
          isOpen={isDebugOpen}
          onClose={() => setIsDebugOpen(false)}
        />

        <Camera
          videoRef={camera.videoRef}
          isActive={camera.isActive}
          isStarting={camera.isStarting}
          detections={detector.detections}
          placeholderHint={placeholderHint}
        >
          {mode === 'read-text' && ocr.lastResult && (
            <OcrPanel
              result={ocr.lastResult}
              onReadAgain={handleReadOcrAgain}
              onClear={ocr.clearResult}
            />
          )}
        </Camera>

        <ModeBar
          isRunning={isRunning}
          isBusy={isBusy}
          isCameraActive={camera.isActive}
          isCameraStarting={camera.isStarting}
          mode={mode}
          ocrStatus={ocr.status}
          ocrLanguage={ocr.language}
          isSpeaking={speech.isSpeaking}
          vibrationEnabled={settings.vibrationEnabled}
          voiceSupported={voice.isSupported}
          isListening={voice.isListening}
          onToggleRun={handleToggleRun}
          onStartOcrCamera={handleStartOcrCamera}
          onStopCamera={handleStopOcrCamera}
          onCaptureOcr={handleCaptureOcr}
          onStopSpeech={handleStopSpeech}
          onChangeOcrLanguage={handleChangeOcrLanguage}
          onToggleVoice={voice.toggleListening}
          onModeChange={handleModeChange}
        />
      </div>
    </>
  );
}

export default App;
