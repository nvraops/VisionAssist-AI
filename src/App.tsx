import { useCallback, useEffect, useRef, useState } from 'react';
import {
  type AssistBannerData,
  AssistResultCard,
} from './components/AssistResultCard';
import { Camera } from './components/Camera';
import { DebugPanel } from './components/DebugPanel';
import { HowToUseModal } from './components/HowToUseModal';
import { type InputSource, ModeBar } from './components/ModeBar';
import { OcrPanel } from './components/OcrPanel';
import { SafetyDisclaimer } from './components/SafetyDisclaimer';
import { SettingsPanel } from './components/SettingsPanel';
import { type AppMode, StatusBanner } from './components/StatusBanner';
import { VideoResultsPanel } from './components/VideoResultsPanel';
import { useCamera } from './hooks/useCamera';
import { useDetector } from './hooks/useDetector';
import { useInstallPrompt } from './hooks/useInstallPrompt';
import { type OcrLanguage, type OcrResult, useOcr } from './hooks/useOcr';
import { usePwaUpdate } from './hooks/usePwaUpdate';
import { useSceneDescribe } from './hooks/useSceneDescribe';
import { useSpeech } from './hooks/useSpeech';
import { useVideoFile } from './hooks/useVideoFile';
import { useVoiceCommands } from './hooks/useVoiceCommands';
import { useWakeLock } from './hooks/useWakeLock';
import {
  AnnouncementTracker,
  OBSTACLE_ALERT_COOLDOWN_MS,
  ObstacleAlertTracker,
} from './lib/announce';
import { formatColorAnnouncement, sampleCenterColor } from './lib/colorDetect';
import { formatCurrencyResult, identifyRupeeNote } from './lib/currencyDetect';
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
import {
  getObstacleAlertPhrase,
  getSpeechBcp47,
  type SpeechLanguage,
} from './lib/speechLocale';
import {
  buildVideoSummary,
  createVideoDetectionEntry,
  formatVideoTimestamp,
  type VideoDetectionEntry,
} from './lib/videoResults';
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
  const [source, setSource] = useState<InputSource>('camera');
  const [mode, setMode] = useState<AppMode>('look-around');
  const [isDetectingDesired, setIsDetectingDesired] = useState(false);
  const [isDebugOpen, setIsDebugOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  const [isCurrencyScanning, setIsCurrencyScanning] = useState(false);
  const [isFileSpeechEnabled, setIsFileSpeechEnabled] = useState(false);
  const [isTabVisible, setIsTabVisible] = useState(
    () => typeof document === 'undefined' || document.visibilityState !== 'hidden',
  );
  const [assistResult, setAssistResult] = useState<AssistBannerData | null>(null);
  const [videoEntries, setVideoEntries] = useState<VideoDetectionEntry[]>([]);
  const [videoCounts, setVideoCounts] = useState<Record<string, number>>({});
  const [settings, setSettings] = useState<AppSettings>(loadSettings);

  const announcementTrackerRef = useRef(
    new AnnouncementTracker({ cooldownMs: 5000 }),
  );
  const obstacleTrackerRef = useRef(
    new ObstacleAlertTracker(OBSTACLE_ALERT_COOLDOWN_MS),
  );
  const nextVideoEntryIdRef = useRef(1);
  const lastVideoLogTimeRef = useRef(0);
  const lastVideoSignatureRef = useRef('');
  const lastVideoDebugCountRef = useRef(-1);
  const detectOnceRef = useRef<() => Promise<void>>(() => Promise.resolve());

  const speech = useSpeech({
    defaultRate: SPEECH_RATE_VALUES[settings.speechRate],
    defaultLang: getSpeechBcp47(settings.speechLanguage),
  });
  const camera = useCamera();
  const videoFile = useVideoFile({
    onSeekedOrPaused: () => {
      void detectOnceRef.current();
    },
    onFormatError: (message) => {
      speech.speak(message, { interrupt: true, force: true, lang: 'en-US' });
    },
  });
  const install = useInstallPrompt();
  const sceneDescribe = useSceneDescribe();
  useWakeLock(source === 'camera' && camera.isActive);

  useEffect(() => {
    const handleVisibility = () => {
      const visible = document.visibilityState !== 'hidden';
      setIsTabVisible(visible);
      if (!visible) {
        videoFile.pause();
        if (camera.isActive || videoFile.isPlaying) {
          logDebugEvent('visibility', 'Detection paused (tab hidden)');
        }
      } else if (camera.isActive || videoFile.isReady) {
        logDebugEvent('visibility', 'Tab visible');
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [camera.isActive, videoFile]);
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
      if (source === 'file') {
        const videoTime = videoFile.videoRef.current?.currentTime ?? 0;
        if (detections.length !== lastVideoDebugCountRef.current) {
          lastVideoDebugCountRef.current = detections.length;
          logDebugEvent(
            'video-file',
            `Detected ${detections.length} object${detections.length === 1 ? '' : 's'} at ${formatVideoTimestamp(videoTime)}`,
          );
        }

        if (detections.length > 0) {
          const signature = detections
            .map((d) => `${d.label}:${d.position}:${d.distance}`)
            .join('|');
          const now = Date.now();
          const changed = signature !== lastVideoSignatureRef.current;
          const elapsed = now - lastVideoLogTimeRef.current;

          if (changed || elapsed >= 1500) {
            lastVideoSignatureRef.current = signature;
            lastVideoLogTimeRef.current = now;
            const entry = createVideoDetectionEntry(
              nextVideoEntryIdRef.current++,
              videoTime,
              detections,
            );
            setVideoEntries((prev) => [entry, ...prev].slice(0, 200));

            const uniqueLabels = new Set(detections.map((d) => d.label));
            setVideoCounts((prev) => {
              const next = { ...prev };
              for (const label of uniqueLabels) {
                next[label] = (next[label] ?? 0) + 1;
              }
              return next;
            });
          }
        }

        // Obstacle alert and vibration are disabled in file mode; speech is optional.
        if (isFileSpeechEnabled) {
          const phrases = announcementTrackerRef.current.evaluate(
            detections,
            Date.now(),
            settings.speechLanguage,
          );
          if (phrases.length > 0) {
            speech.speak(phrases.join('. '), { force: true });
          }
        }
        return;
      }

      if (mode !== 'look-around') return;

      const obstacle = findObstacleAhead(detections, frameWidth);
      if (obstacle && obstacleTrackerRef.current.shouldAlert(true)) {
        vibrateIfEnabled(settings.vibrationEnabled, [120, 60, 120]);
        speech.speak(getObstacleAlertPhrase(settings.speechLanguage), {
          interrupt: true,
        });
        logDebugEvent(
          'obstacle',
          `Alert: ${obstacle.label} (${Math.round(obstacle.areaRatio * 100)}% frame)`,
        );
        return;
      }

      const phrases = announcementTrackerRef.current.evaluate(
        detections,
        Date.now(),
        settings.speechLanguage,
      );
      if (phrases.length > 0) {
        speech.speak(phrases.join('. '));
      }
    },
    [
      isFileSpeechEnabled,
      mode,
      settings.speechLanguage,
      settings.vibrationEnabled,
      source,
      speech,
      videoFile.videoRef,
    ],
  );

  // Keep object detection paused when tab is hidden, in Read Text mode, or while OCR/currency/scene runs.
  const activeVideoRef = source === 'file' ? videoFile.videoRef : camera.videoRef;
  const detectorEnabled =
    isTabVisible &&
    (source === 'file'
      ? videoFile.isReady && videoFile.isPlaying
      : isDetectingDesired &&
        camera.isActive &&
        mode !== 'read-text' &&
        !ocr.isRecognizing &&
        !isCurrencyScanning &&
        !sceneDescribe.isDescribing);

  const isFrontCameraMirrored =
    source === 'camera' && camera.facingMode === 'user';

  const detector = useDetector({
    videoRef: activeVideoRef,
    enabled: detectorEnabled,
    mirrored: isFrontCameraMirrored,
    preserveDetections: source === 'file' && videoFile.isReady,
    intervalMs: 250,
    minScore: 0.5,
    onProgressSpeak: handleDetectorProgressSpeak,
    onDetections: handleDetections,
  });

  useEffect(() => {
    detectOnceRef.current = detector.detectOnce;
  }, [detector.detectOnce]);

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
        const camMsg =
          camera.errorRef.current ||
          'Camera could not be started. Check permissions and try again.';
        speech.speak(camMsg, { interrupt: true, force: true, lang: 'en-US' });
      } else if (!modelOk) {
        camera.stopCamera();
        const modelMsg =
          detector.errorRef.current ||
          'Object detection model failed to load. Check your connection and tap Start again.';
        speech.speak(modelMsg, { interrupt: true, force: true, lang: 'en-US' });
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
      const camMsg =
        camera.errorRef.current ||
        'Camera could not be started. Check permissions and try again.';
      speech.speak(camMsg, {
        interrupt: true,
        force: true,
        lang: 'en-US',
      });
      return;
    }

    if (!ocrOk) {
      const ocrMsg =
        ocr.errorRef.current ||
        'Failed to load text reader. Check your connection and try again.';
      speech.speak(ocrMsg, {
        interrupt: true,
        force: true,
        lang: 'en-US',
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
    setAssistResult(null);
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
        speech.speak(
          ocr.errorRef.current || `Failed to load ${label} text reader.`,
          {
            interrupt: true,
            force: true,
            lang: 'en-US',
          },
        );
      }
    },
    [ocr, speech],
  );

  const handleStopSpeech = useCallback(() => {
    speech.stop();
  }, [speech]);

  const handleSwitchCameraFacing = useCallback(async () => {
    const nextLabel =
      camera.facingMode === 'environment' ? 'front' : 'rear';
    announcementTrackerRef.current.reset();
    obstacleTrackerRef.current.reset();
    const ok = await camera.switchFacingMode();
    if (ok) {
      speech.speak(`Switched to ${nextLabel} camera.`, {
        interrupt: true,
        force: true,
        lang: 'en-US',
      });
    } else {
      speech.speak(
        camera.errorRef.current || `Could not switch to ${nextLabel} camera.`,
        { interrupt: true, force: true, lang: 'en-US' },
      );
    }
  }, [camera, speech]);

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
            speech.speak(
              ocr.errorRef.current || 'Failed to load text reader.',
              {
                interrupt: true,
                force: true,
                lang: 'en-US',
              },
            );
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

  const handleChangeSpeechLanguage = useCallback(
    (nextLang: SpeechLanguage) => {
      setSettings((prev) => {
        const updated: AppSettings = { ...prev, speechLanguage: nextLang };
        saveSettings(updated);
        return updated;
      });
      vibrateIfEnabled(settings.vibrationEnabled, 20);
      logDebugEvent('settings', `Speech language set to ${nextLang}`);
      const confirmPhrase =
        nextLang === 'hi'
          ? 'अब हिंदी में बोला जाएगा।'
          : nextLang === 'ta'
            ? 'இனி தமிழில் பேசப்படும்.'
            : 'Speech language set to English.';
      speech.speak(confirmPhrase, {
        interrupt: true,
        force: true,
        lang: getSpeechBcp47(nextLang),
      });
    },
    [settings.vibrationEnabled, speech],
  );

  const handleIdentifyColor = useCallback(() => {
    ocr.clearResult();
    const color = camera.videoRef.current
      ? sampleCenterColor(camera.videoRef.current)
      : null;

    if (!color) {
      const msg =
        settings.speechLanguage === 'hi'
          ? 'कैमरा फ़्रेम अभी तैयार नहीं है।'
          : settings.speechLanguage === 'ta'
            ? 'கேமரா காட்சி இன்னும் தயாராகவில்லை.'
            : 'Camera frame is not ready yet.';
      speech.speak(msg, { interrupt: true, force: true });
      return;
    }

    const spoken = formatColorAnnouncement(color, settings.speechLanguage);
    logDebugEvent('color', `${color.nameEn} (${color.hex})`);
    setAssistResult({
      kind: 'color',
      title: `Color • ${color.hex}`,
      text: spoken,
      swatchHex: color.hex,
    });
    speech.speak(spoken, {
      interrupt: true,
      force: true,
      lang: getSpeechBcp47(settings.speechLanguage),
    });
  }, [camera.videoRef, ocr, settings.speechLanguage, speech]);

  const handleIdentifyCurrency = useCallback(async () => {
    ocr.clearResult();
    const video = camera.videoRef.current;
    if (!video) {
      return;
    }

    setIsCurrencyScanning(true);
    const checkingPhrase =
      settings.speechLanguage === 'hi'
        ? 'रुपये का नोट जाँच रहे हैं।'
        : settings.speechLanguage === 'ta'
          ? 'ரூபாய் நோட்டைச் சரிபார்க்கிறோம்.'
          : 'Checking currency note.';
    speech.speak(checkingPhrase, { interrupt: true, force: true });

    try {
      const centerColor = sampleCenterColor(video);
      const raw = await ocr.recognizeRawFrame(video, 'eng');
      const result = identifyRupeeNote({
        ocrText: raw?.text ?? '',
        ocrConfidence: raw?.confidence ?? 0,
        hsl: centerColor,
      });
      const text = formatCurrencyResult(result, settings.speechLanguage);
      logDebugEvent(
        'currency',
        `denom=${result.denomination ?? 'none'} (${result.matchedSignal})`,
      );
      setAssistResult({
        kind: 'currency',
        title: 'Rupee ₹ Note',
        text,
      });
      speech.speak(text, {
        interrupt: true,
        force: true,
        lang: getSpeechBcp47(settings.speechLanguage),
      });
    } finally {
      setIsCurrencyScanning(false);
    }
  }, [camera.videoRef, ocr, settings.speechLanguage, speech]);

  const handleDescribeScene = useCallback(async () => {
    ocr.clearResult();
    const describingPhrase =
      settings.speechLanguage === 'hi'
        ? 'दृश्य का विवरण बना रहे हैं।'
        : settings.speechLanguage === 'ta'
          ? 'காட்சியை விவரிக்கிறோம்.'
          : 'Describing scene.';
    speech.speak(describingPhrase, { interrupt: true, force: true });

    const outcome = await sceneDescribe.describeFrame(
      camera.videoRef.current,
      settings.speechLanguage,
    );
    const text = outcome.description ?? outcome.errorMessage;
    if (!text) return;

    setAssistResult({
      kind: 'scene',
      title: outcome.description ? 'Scene Description' : 'Describe Scene',
      text,
    });
    speech.speak(text, {
      interrupt: true,
      force: true,
      lang: getSpeechBcp47(settings.speechLanguage),
    });
  }, [camera.videoRef, ocr, sceneDescribe, settings.speechLanguage, speech]);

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

  const handleSourceChange = useCallback(
    (nextSource: InputSource) => {
      if (nextSource === source) return;
      speech.stop();
      announcementTrackerRef.current.reset();
      obstacleTrackerRef.current.reset();
      detector.clearDetections();
      setAssistResult(null);
      ocr.clearResult();

      if (nextSource === 'file') {
        setIsDetectingDesired(false);
        camera.stopCamera();
        setSource('file');
        logDebugEvent('source', 'Switched source to Video File');
        speech.speak('Video file mode. Choose a local video file.', {
          interrupt: true,
          force: true,
          lang: 'en-US',
        });
      } else {
        videoFile.clearFile();
        setVideoEntries([]);
        setVideoCounts({});
        lastVideoSignatureRef.current = '';
        lastVideoDebugCountRef.current = -1;
        setSource('camera');
        logDebugEvent('source', 'Switched source to Camera');
        speech.speak('Camera mode.', {
          interrupt: true,
          force: true,
          lang: 'en-US',
        });
      }
    },
    [camera, detector, ocr, source, speech, videoFile],
  );

  const handleSelectVideoFile = useCallback(
    async (file: File | null) => {
      if (!file) return;
      setVideoEntries([]);
      setVideoCounts({});
      lastVideoSignatureRef.current = '';
      lastVideoLogTimeRef.current = 0;
      lastVideoDebugCountRef.current = -1;
      announcementTrackerRef.current.reset();
      detector.clearDetections();

      videoFile.selectFile(file);

      if (detector.status !== 'ready') {
        speech.speak('Loading object detection for video file.', {
          interrupt: true,
          force: true,
          lang: 'en-US',
        });
        const ok = await detector.loadModel();
        if (ok) {
          await detector.detectOnce();
        }
      }
    },
    [detector, speech, videoFile],
  );

  const handleToggleFileSpeech = useCallback(() => {
    setIsFileSpeechEnabled((prev) => {
      const next = !prev;
      if (!next) {
        speech.stop();
      } else {
        announcementTrackerRef.current.reset();
        speech.speak('Clip speech on.', {
          interrupt: true,
          force: true,
          lang: 'en-US',
        });
      }
      logDebugEvent('video-file', `Clip speech ${next ? 'enabled' : 'disabled'}`);
      return next;
    });
  }, [speech]);

  const handleVoiceCommand = useCallback(
    async (command: VoiceCommand) => {
      if (source === 'file') {
        if (command === 'stop') {
          videoFile.pause();
          speech.stop();
        }
        return;
      }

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
        case 'color':
          if (camera.isActive) {
            handleIdentifyColor();
          }
          break;
        case 'currency':
          if (camera.isActive) {
            await handleIdentifyCurrency();
          }
          break;
        case 'describe':
          if (camera.isActive && sceneDescribe.isAvailable) {
            await handleDescribeScene();
          }
          break;
      }
    },
    [
      camera,
      handleCaptureOcr,
      handleChangeOcrLanguage,
      handleDescribeScene,
      handleIdentifyColor,
      handleIdentifyCurrency,
      handleModeChange,
      handleStartOcrCamera,
      handleToggleRun,
      isDetectingDesired,
      mode,
      sceneDescribe.isAvailable,
      source,
      speech,
      videoFile,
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
    source === 'file'
      ? videoFile.error || detector.error
      : camera.error || (mode === 'read-text' ? ocr.error : detector.error);

  const placeholderTitle =
    source === 'file'
      ? videoFile.fileName
        ? 'Loading video clip…'
        : 'No video selected'
      : undefined;

  const placeholderHint =
    source === 'file'
      ? 'Tap Choose Video File below to run object detection locally on a video from your device.'
      : mode === 'read-text'
        ? 'Tap Start Camera to Read Text below, then point at printed text and tap Capture.'
        : 'Tap the large Start Look Around button below to begin detecting objects around you.';

  const videoSummary = buildVideoSummary(videoCounts);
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
          source={source}
          isFileReady={videoFile.isReady}
          isFilePlaying={videoFile.isPlaying}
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
          onChangeSpeechLanguage={handleChangeSpeechLanguage}
          onToggleVibration={handleToggleVibration}
          onClose={() => setIsSettingsOpen(false)}
        />

        <DebugPanel
          isOpen={isDebugOpen}
          onClose={() => setIsDebugOpen(false)}
        />

        <Camera
          videoRef={activeVideoRef}
          isActive={source === 'file' ? videoFile.isReady : camera.isActive}
          isStarting={source === 'file' ? false : camera.isStarting}
          detections={detector.detections}
          mirrored={isFrontCameraMirrored}
          autoPlay={source === 'camera'}
          muted={source === 'camera' || !isFileSpeechEnabled}
          placeholderTitle={placeholderTitle}
          placeholderHint={placeholderHint}
          videoAriaLabel={
            source === 'file'
              ? `Loaded local video ${videoFile.fileName ?? ''}`
              : camera.facingMode === 'user'
                ? 'Live front camera view (mirrored)'
                : 'Live rear camera view'
          }
        >
          {source === 'file' && (videoFile.isReady || videoEntries.length > 0) ? (
            <VideoResultsPanel
              fileName={videoFile.fileName}
              summary={videoSummary}
              entries={videoEntries}
              onClear={() => {
                setVideoEntries([]);
                setVideoCounts({});
                lastVideoSignatureRef.current = '';
              }}
            />
          ) : assistResult ? (
            <AssistResultCard
              result={assistResult}
              onReadAgain={(text) =>
                speech.speak(text, {
                  interrupt: true,
                  force: true,
                  lang: getSpeechBcp47(settings.speechLanguage),
                })
              }
              onClear={() => setAssistResult(null)}
            />
          ) : (
            mode === 'read-text' &&
            ocr.lastResult && (
              <OcrPanel
                result={ocr.lastResult}
                onReadAgain={handleReadOcrAgain}
                onClear={ocr.clearResult}
              />
            )
          )}
        </Camera>

        <ModeBar
          source={source}
          isRunning={isRunning}
          isBusy={isBusy}
          isCameraActive={camera.isActive}
          isCameraStarting={camera.isStarting}
          facingMode={camera.facingMode}
          mode={mode}
          ocrStatus={ocr.status}
          ocrLanguage={ocr.language}
          isSpeaking={speech.isSpeaking}
          hasLastSpoken={Boolean(speech.lastSpoken)}
          vibrationEnabled={settings.vibrationEnabled}
          voiceSupported={voice.isSupported}
          isListening={voice.isListening}
          isDescribing={sceneDescribe.isDescribing || isCurrencyScanning}
          isDescribeAvailable={sceneDescribe.isAvailable}
          fileName={videoFile.fileName}
          isFileReady={videoFile.isReady}
          isFilePlaying={videoFile.isPlaying}
          isFileLooping={videoFile.isLooping}
          isFileSpeechEnabled={isFileSpeechEnabled}
          fileCurrentTime={videoFile.currentTime}
          fileDuration={videoFile.duration}
          onSourceChange={handleSourceChange}
          onSwitchCameraFacing={() => void handleSwitchCameraFacing()}
          onRepeatLast={() => {
            speech.repeatLast();
          }}
          onSelectVideoFile={(file) => void handleSelectVideoFile(file)}
          onToggleFilePlayPause={() => void videoFile.togglePlayPause()}
          onSeekFile={videoFile.seekTo}
          onToggleFileLoop={() => videoFile.setLooping(!videoFile.isLooping)}
          onToggleFileSpeech={handleToggleFileSpeech}
          onToggleRun={handleToggleRun}
          onStartOcrCamera={handleStartOcrCamera}
          onStopCamera={handleStopOcrCamera}
          onCaptureOcr={handleCaptureOcr}
          onStopSpeech={handleStopSpeech}
          onChangeOcrLanguage={handleChangeOcrLanguage}
          onIdentifyColor={handleIdentifyColor}
          onIdentifyCurrency={() => void handleIdentifyCurrency()}
          onDescribeScene={() => void handleDescribeScene()}
          onToggleVoice={voice.toggleListening}
          onModeChange={handleModeChange}
        />
      </div>
    </>
  );
}

export default App;
