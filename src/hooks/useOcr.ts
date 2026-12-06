import { useCallback, useEffect, useRef, useState } from 'react';
import type Tesseract from 'tesseract.js';
import { logDebugError, logDebugEvent } from '../lib/debugLog';
import { captureAndPreprocessFrame } from '../lib/ocrPreprocess';

export type OcrLanguage = 'eng' | 'tam';
export type OcrStatus = 'idle' | 'loading' | 'ready' | 'recognizing' | 'error';

export interface OcrResult {
  text: string;
  confidence: number;
  isClear: boolean;
  language: OcrLanguage;
}

export interface UseOcrOptions {
  onProgressSpeak?: (progressPercent: number, language: OcrLanguage) => void;
}

export interface UseOcrResult {
  status: OcrStatus;
  progress: number;
  language: OcrLanguage;
  loadedLanguage: OcrLanguage | null;
  error: string | null;
  errorRef: React.RefObject<string | null>;
  lastResult: OcrResult | null;
  isRecognizing: boolean;
  setLanguage: (lang: OcrLanguage) => Promise<boolean>;
  loadOcr: (lang?: OcrLanguage) => Promise<boolean>;
  recognizeFrame: (
    video: HTMLVideoElement | null,
    langOverride?: OcrLanguage,
  ) => Promise<OcrResult | null>;
  recognizeRawFrame: (
    video: HTMLVideoElement | null,
    langOverride?: OcrLanguage,
  ) => Promise<{ text: string; confidence: number } | null>;
  clearResult: () => void;
}

export const LOW_CONFIDENCE_MESSAGE =
  'No clear text found, try moving closer or improving the light';

const TESSERACT_BASE_PATH = '/tesseract';
const TESSERACT_WORKER_PATH = '/tesseract/worker.min.js';
const MIN_OCR_CONFIDENCE = 45;

let sharedWorker: Tesseract.Worker | null = null;
let sharedLoadedLanguage: OcrLanguage | null = null;
let sharedTaskQueue: Promise<unknown> = Promise.resolve();
let activeLogger: ((msg: Tesseract.LoggerMessage) => void) | null = null;

function mapLoadingStageProgress(
  status: string,
  stageProgress: number,
  isReinit: boolean,
): number | null {
  const clamped = Math.max(0, Math.min(1, stageProgress));
  if (isReinit) {
    switch (status) {
      case 'loading language traineddata':
        return Math.round(10 + clamped * 70);
      case 'initializing api':
        return Math.round(80 + clamped * 18);
      default:
        return null;
    }
  }

  switch (status) {
    case 'loading tesseract core':
      return Math.round(clamped * 30);
    case 'initializing tesseract':
      return Math.round(30 + clamped * 15);
    case 'loading language traineddata':
      return Math.round(45 + clamped * 35);
    case 'initializing api':
      return Math.round(80 + clamped * 18);
    default:
      return null;
  }
}

export function normalizeOcrText(raw: string): string {
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .join('\n')
    .trim();
}

export function evaluateOcrOutput(
  rawText: string,
  confidence: number,
  language: OcrLanguage,
): OcrResult {
  const cleaned = normalizeOcrText(rawText);
  const hasLettersOrDigits = /[\p{L}\p{N}]/u.test(cleaned);
  const isClear =
    cleaned.length > 0 && hasLettersOrDigits && confidence >= MIN_OCR_CONFIDENCE;

  return {
    text: isClear ? cleaned : LOW_CONFIDENCE_MESSAGE,
    confidence: Math.round(confidence),
    isClear,
    language,
  };
}

export function useOcr(options: UseOcrOptions = {}): UseOcrResult {
  const [language, setLanguageState] = useState<OcrLanguage>('eng');
  const [loadedLanguage, setLoadedLanguage] = useState<OcrLanguage | null>(
    sharedLoadedLanguage,
  );
  const [status, setStatus] = useState<OcrStatus>(
    sharedWorker ? 'ready' : 'idle',
  );
  const [progress, setProgress] = useState<number>(sharedWorker ? 100 : 0);
  const [error, setError] = useState<string | null>(null);
  const errorRef = useRef<string | null>(null);
  const [lastResult, setLastResult] = useState<OcrResult | null>(null);

  const onProgressSpeakRef = useRef(options.onProgressSpeak);
  const lastSpokenMilestoneRef = useRef<number>(-1);
  const languageRef = useRef<OcrLanguage>(language);

  useEffect(() => {
    onProgressSpeakRef.current = options.onProgressSpeak;
  }, [options.onProgressSpeak]);

  useEffect(() => {
    languageRef.current = language;
  }, [language]);

  const reportLoadProgress = useCallback(
    (pct: number, targetLang: OcrLanguage) => {
      const clamped = Math.max(0, Math.min(100, Math.round(pct)));
      setProgress(clamped);

      const milestone = Math.floor(clamped / 25) * 25;
      if (
        milestone >= 25 &&
        milestone < 100 &&
        milestone > lastSpokenMilestoneRef.current
      ) {
        lastSpokenMilestoneRef.current = milestone;
        onProgressSpeakRef.current?.(milestone, targetLang);
      }
    },
    [],
  );

  const ensureWorker = useCallback(
    async (targetLang: OcrLanguage): Promise<Tesseract.Worker> => {
      if (sharedWorker && sharedLoadedLanguage === targetLang) {
        setStatus('ready');
        setProgress(100);
        setLoadedLanguage(targetLang);
        return sharedWorker;
      }

      const task = sharedTaskQueue.then(async () => {
        if (sharedWorker && sharedLoadedLanguage === targetLang) {
          setStatus('ready');
          setProgress(100);
          setLoadedLanguage(targetLang);
          return sharedWorker;
        }

        const isReinit = sharedWorker !== null;
        setStatus('loading');
        errorRef.current = null;
        setError(null);
        lastSpokenMilestoneRef.current = -1;
        reportLoadProgress(0, targetLang);

        activeLogger = (msg) => {
          const pct = mapLoadingStageProgress(
            msg.status,
            msg.progress,
            isReinit,
          );
          if (pct !== null) {
            reportLoadProgress(pct, targetLang);
          }
        };

        try {
          if (!sharedWorker) {
            const { createWorker, OEM } = await import('tesseract.js');
            sharedWorker = await createWorker(
              targetLang,
              OEM.LSTM_ONLY,
              {
                workerPath: TESSERACT_WORKER_PATH,
                corePath: TESSERACT_BASE_PATH,
                langPath: TESSERACT_BASE_PATH,
                workerBlobURL: false,
                gzip: true,
                logger: (msg) => {
                  activeLogger?.(msg);
                },
              },
            );
            logDebugEvent('ocr', `OCR worker created (${targetLang})`);
            logDebugEvent('ocr', `Language loaded: ${targetLang}`);
          } else {
            await sharedWorker.reinitialize(targetLang);
            logDebugEvent('ocr', `Language loaded: ${targetLang}`);
          }

          sharedLoadedLanguage = targetLang;
          setLoadedLanguage(targetLang);
          setProgress(100);
          setStatus('ready');
          return sharedWorker;
        } catch (err) {
          if (!isReinit && sharedWorker) {
            try {
              await sharedWorker.terminate();
            } catch {
              // Ignore cleanup errors.
            }
            sharedWorker = null;
            sharedLoadedLanguage = null;
          }
          throw err;
        } finally {
          activeLogger = null;
        }
      });

      sharedTaskQueue = task.catch(() => undefined);
      return task;
    },
    [reportLoadProgress],
  );

  const loadOcr = useCallback(
    async (lang?: OcrLanguage): Promise<boolean> => {
      const targetLang = lang ?? languageRef.current;
      try {
        await ensureWorker(targetLang);
        return true;
      } catch (err) {
        const rawMessage =
          err instanceof Error
            ? err.message
            : 'Failed to load OCR text recognition.';
        const isOffline =
          typeof navigator !== 'undefined' && navigator.onLine === false;
        const langLabel = targetLang === 'tam' ? 'Tamil' : 'English';
        const looksLikeFetchError =
          isOffline ||
          /network|fetch|failed|load|offline|abort|timeout/i.test(rawMessage);
        const friendlyMessage = looksLikeFetchError
          ? `Could not load ${langLabel} OCR pack${isOffline ? ' while offline' : ''}. Connect to the internet once while using ${langLabel} Read Text so it can be cached, then try again.`
          : `Failed to load ${langLabel} text reader (${rawMessage}). Try again or switch OCR language.`;
        logDebugError('ocr', friendlyMessage);
        errorRef.current = friendlyMessage;
        setError(friendlyMessage);
        setStatus('error');
        return false;
      }
    },
    [ensureWorker],
  );

  const setLanguage = useCallback(
    async (nextLang: OcrLanguage): Promise<boolean> => {
      setLanguageState(nextLang);
      languageRef.current = nextLang;
      return loadOcr(nextLang);
    },
    [loadOcr],
  );

  const recognizeRawFrame = useCallback(
    async (
      video: HTMLVideoElement | null,
      langOverride?: OcrLanguage,
    ): Promise<{ text: string; confidence: number } | null> => {
      if (!video) {
        setError('Camera is not active.');
        return null;
      }

      const targetLang = langOverride ?? languageRef.current;

      try {
        const worker = await ensureWorker(targetLang);

        const preprocessedCanvas = captureAndPreprocessFrame(video);
        if (!preprocessedCanvas) {
          setError('Camera frame is not ready yet. Please try again.');
          return null;
        }

        setStatus('recognizing');
        setError(null);
        setProgress(0);
        logDebugEvent(
          'ocr',
          `Recognize started (${targetLang}, ${preprocessedCanvas.width}x${preprocessedCanvas.height})`,
        );

        activeLogger = (msg) => {
          if (msg.status === 'recognizing text') {
            setProgress(Math.round(Math.max(0, Math.min(1, msg.progress)) * 100));
          }
        };

        const recognitionPromise = sharedTaskQueue.then(() =>
          worker.recognize(preprocessedCanvas),
        );
        sharedTaskQueue = recognitionPromise.catch(() => undefined);

        const response = await recognitionPromise;
        activeLogger = null;
        setProgress(100);
        setStatus('ready');

        return {
          text: response.data.text,
          confidence: Math.round(response.data.confidence),
        };
      } catch (err) {
        activeLogger = null;
        const message =
          err instanceof Error
            ? err.message
            : 'Failed to recognize text from camera frame.';
        logDebugError('ocr', message);
        setError(message);
        setStatus('error');
        return null;
      }
    },
    [ensureWorker],
  );

  const recognizeFrame = useCallback(
    async (
      video: HTMLVideoElement | null,
      langOverride?: OcrLanguage,
    ): Promise<OcrResult | null> => {
      const targetLang = langOverride ?? languageRef.current;
      const raw = await recognizeRawFrame(video, targetLang);
      if (!raw) {
        return null;
      }

      const evaluated = evaluateOcrOutput(
        raw.text,
        raw.confidence,
        targetLang,
      );
      logDebugEvent(
        'ocr',
        `Recognize finished (${targetLang}, confidence=${evaluated.confidence}%, clear=${evaluated.isClear})`,
      );
      setLastResult(evaluated);
      return evaluated;
    },
    [recognizeRawFrame],
  );

  const clearResult = useCallback(() => {
    setLastResult(null);
    setError(null);
  }, []);

  return {
    status,
    progress,
    language,
    loadedLanguage,
    error,
    errorRef,
    lastResult,
    isRecognizing: status === 'recognizing',
    setLanguage,
    loadOcr,
    recognizeFrame,
    recognizeRawFrame,
    clearResult,
  };
}
