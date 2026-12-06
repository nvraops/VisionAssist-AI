import { useCallback, useEffect, useRef, useState } from 'react';
import type * as tfTypes from '@tensorflow/tfjs';
import type * as cocoSsdTypes from '@tensorflow-models/coco-ssd';
import { logDebugError, logDebugEvent } from '../lib/debugLog';
import { analyzeDetections, type SpatialDetection } from '../lib/spatial';

export type DetectorStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface UseDetectorOptions {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  enabled: boolean;
  /** Mirror left/right spatial classification (true for front camera). */
  mirrored?: boolean;
  /** Keep last detections visible when paused (e.g. paused/seeked video file). */
  preserveDetections?: boolean;
  /** Target inference rate in milliseconds (~250ms = 4 FPS). */
  intervalMs?: number;
  minScore?: number;
  onProgressSpeak?: (progressPercent: number) => void;
  onDetections?: (detections: SpatialDetection[], frameWidth: number) => void;
}

export interface UseDetectorResult {
  status: DetectorStatus;
  progress: number;
  backend: string | null;
  error: string | null;
  errorRef: React.RefObject<string | null>;
  detections: SpatialDetection[];
  fps: number;
  loadModel: () => Promise<boolean>;
  detectOnce: () => Promise<void>;
  clearDetections: () => void;
}

type VideoWithFrameCallback = HTMLVideoElement & {
  requestVideoFrameCallback?: (
    callback: (now: number, metadata: unknown) => void,
  ) => number;
  cancelVideoFrameCallback?: (handle: number) => void;
};

const LOCAL_MODEL_URL = '/models/coco-ssd/model.json';
const LOCAL_MODEL_SCHEME = 'visionassist-local://coco-ssd/model.json';
const WASM_BASE_PATH = '/wasm/';

let routerRegistered = false;
let activeProgressHandler: ((fraction: number) => void) | null = null;
let sharedModelPromise: Promise<{
  model: cocoSsdTypes.ObjectDetection;
  backend: string;
}> | null = null;
let cachedModel: cocoSsdTypes.ObjectDetection | null = null;
let cachedBackend: string | null = null;

export function useDetector({
  videoRef,
  enabled,
  mirrored = false,
  preserveDetections = false,
  intervalMs = 250,
  minScore = 0.5,
  onProgressSpeak,
  onDetections,
}: UseDetectorOptions): UseDetectorResult {
  const [status, setStatus] = useState<DetectorStatus>(
    cachedModel ? 'ready' : 'idle',
  );
  const [progress, setProgress] = useState<number>(cachedModel ? 100 : 0);
  const [backend, setBackend] = useState<string | null>(cachedBackend);
  const [error, setError] = useState<string | null>(null);
  const errorRef = useRef<string | null>(null);
  const [detections, setDetections] = useState<SpatialDetection[]>([]);
  const [fps, setFps] = useState<number>(0);

  const onProgressSpeakRef = useRef(onProgressSpeak);
  const onDetectionsRef = useRef(onDetections);
  const mirroredRef = useRef(mirrored);
  const lastSpokenMilestoneRef = useRef<number>(-1);

  useEffect(() => {
    onProgressSpeakRef.current = onProgressSpeak;
  }, [onProgressSpeak]);

  useEffect(() => {
    onDetectionsRef.current = onDetections;
  }, [onDetections]);

  useEffect(() => {
    mirroredRef.current = mirrored;
  }, [mirrored]);

  const reportProgress = useCallback((pct: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(pct)));
    setProgress(clamped);

    // Speak progress at 25%, 50%, 75% milestones so speech stays informative without cutting off the start announcement.
    const milestone = Math.floor(clamped / 25) * 25;
    if (milestone >= 25 && milestone < 100 && milestone > lastSpokenMilestoneRef.current) {
      lastSpokenMilestoneRef.current = milestone;
      onProgressSpeakRef.current?.(milestone);
    }
  }, []);

  const loadModel = useCallback(async (): Promise<boolean> => {
    if (cachedModel && cachedBackend) {
      setStatus('ready');
      setProgress(100);
      setBackend(cachedBackend);
      return true;
    }

    setStatus('loading');
    errorRef.current = null;
    setError(null);
    lastSpokenMilestoneRef.current = -1;
    reportProgress(0);

    try {
      if (!sharedModelPromise) {
        sharedModelPromise = (async () => {
          const [tf, wasmBackend, cocoSsd] = await Promise.all([
            import('@tensorflow/tfjs'),
            import('@tensorflow/tfjs-backend-wasm'),
            import('@tensorflow-models/coco-ssd'),
          ]);

          if (!routerRegistered) {
            routerRegistered = true;
            tf.io.registerLoadRouter((url) => {
              if (url === LOCAL_MODEL_SCHEME) {
                return tf.io.http(LOCAL_MODEL_URL, {
                  onProgress: (fraction) => {
                    activeProgressHandler?.(fraction);
                  },
                });
              }
              return null as unknown as tfTypes.io.IOHandler;
            });
          }

          wasmBackend.setWasmPaths(WASM_BASE_PATH);

          let activeBackend: string;
          try {
            const webglReady = await tf.setBackend('webgl');
            if (!webglReady) {
              throw new Error('WebGL backend returned false');
            }
            await tf.ready();
            activeBackend = tf.getBackend() || 'webgl';
          } catch {
            await tf.setBackend('wasm');
            await tf.ready();
            activeBackend = tf.getBackend() || 'wasm';
          }

          reportProgress(10);

          activeProgressHandler = (fraction: number) => {
            // Map model file download progress [0, 1] -> [10, 90]
            reportProgress(10 + fraction * 80);
          };

          const model = await cocoSsd.load({
            base: 'lite_mobilenet_v2',
            modelUrl: LOCAL_MODEL_SCHEME,
          });

          activeProgressHandler = null;
          cachedModel = model;
          cachedBackend = activeBackend;
          logDebugEvent(
            'detector',
            `COCO-SSD model loaded (backend: ${activeBackend})`,
          );
          return { model, backend: activeBackend };
        })().catch((err) => {
          sharedModelPromise = null;
          activeProgressHandler = null;
          throw err;
        });
      }

      const loaded = await sharedModelPromise;
      setBackend(loaded.backend);
      setProgress(100);
      setStatus('ready');
      return true;
    } catch (err) {
      const isOffline =
        typeof navigator !== 'undefined' && navigator.onLine === false;
      const rawMessage =
        err instanceof Error
          ? err.message
          : 'Failed to load object detection model.';
      const friendlyMessage = isOffline
        ? 'You are offline and the object detection model is not cached yet. Connect to the internet once, then tap Start again.'
        : `Object detection model failed to load (${rawMessage}). Check your connection and tap Start again.`;
      logDebugError('detector', friendlyMessage);
      errorRef.current = friendlyMessage;
      setError(friendlyMessage);
      setStatus('error');
      return false;
    }
  }, [reportProgress]);

  const isSinglePassRunningRef = useRef(false);

  const clearDetections = useCallback(() => {
    setDetections([]);
    setFps(0);
  }, []);

  const detectOnce = useCallback(async (): Promise<void> => {
    if (isSinglePassRunningRef.current) return;
    const video = videoRef.current;
    const model = cachedModel;
    if (
      !model ||
      !video ||
      video.readyState < 2 ||
      video.videoWidth <= 0 ||
      video.videoHeight <= 0
    ) {
      return;
    }

    isSinglePassRunningRef.current = true;
    try {
      const frameWidth = video.videoWidth;
      const frameHeight = video.videoHeight;
      const raw = await model.detect(video, 20, minScore);
      const spatial = analyzeDetections(
        raw,
        frameWidth,
        frameHeight,
        minScore,
        mirroredRef.current,
      );
      setDetections(spatial);
      onDetectionsRef.current?.(spatial, frameWidth);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Object detection failed on frame.';
      logDebugError('detector', message);
      setError(message);
    } finally {
      isSinglePassRunningRef.current = false;
    }
  }, [minScore, videoRef]);

  useEffect(() => {
    if (!enabled || status !== 'ready' || !cachedModel) {
      return;
    }

    let cancelled = false;
    let frameCallbackId = 0;
    let intervalId = 0;
    let isInferring = false;
    let lastInferenceStart = 0;
    let lastCompletedAt = 0;

    const runDetectionStep = (now: number) => {
      if (cancelled) return;
      const video = videoRef.current;
      const model = cachedModel;

      if (
        !isInferring &&
        model &&
        video &&
        video.readyState >= 2 &&
        video.videoWidth > 0 &&
        video.videoHeight > 0 &&
        now - lastInferenceStart >= intervalMs
      ) {
        isInferring = true;
        lastInferenceStart = now;

        const frameWidth = video.videoWidth;
        const frameHeight = video.videoHeight;

        model
          .detect(video, 20, minScore)
          .then((raw) => {
            if (cancelled) return;
            const completedAt = performance.now();
            if (lastCompletedAt > 0) {
              const delta = completedAt - lastCompletedAt;
              if (delta > 0) {
                setFps(Math.round((1000 / delta) * 10) / 10);
              }
            }
            lastCompletedAt = completedAt;

            const spatial = analyzeDetections(
              raw,
              frameWidth,
              frameHeight,
              minScore,
              mirroredRef.current,
            );
            setDetections(spatial);
            onDetectionsRef.current?.(spatial, frameWidth);
          })
          .catch((err) => {
            if (!cancelled) {
              const message =
                err instanceof Error
                  ? err.message
                  : 'Object detection failed on frame.';
              logDebugError('detector', message);
              setError(message);
            }
          })
          .finally(() => {
            isInferring = false;
          });
      }
    };

    const videoEl = videoRef.current as VideoWithFrameCallback | null;
    if (videoEl && typeof videoEl.requestVideoFrameCallback === 'function') {
      const onVideoFrame = (now: number) => {
        if (cancelled) return;
        runDetectionStep(now);
        const currentVideo = videoRef.current as VideoWithFrameCallback | null;
        if (!cancelled && currentVideo?.requestVideoFrameCallback) {
          frameCallbackId = currentVideo.requestVideoFrameCallback(onVideoFrame);
        }
      };
      frameCallbackId = videoEl.requestVideoFrameCallback(onVideoFrame);

      return () => {
        cancelled = true;
        if (frameCallbackId && videoEl.cancelVideoFrameCallback) {
          videoEl.cancelVideoFrameCallback(frameCallbackId);
        }
      };
    }

    // Interval fallback when requestVideoFrameCallback is unavailable.
    intervalId = window.setInterval(() => {
      runDetectionStep(performance.now());
    }, Math.min(100, intervalMs));

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [enabled, status, videoRef, intervalMs, minScore]);

  return {
    status,
    progress,
    backend,
    error,
    errorRef,
    detections: enabled || preserveDetections ? detections : [],
    fps: enabled ? fps : 0,
    loadModel,
    detectOnce,
    clearDetections,
  };
}
