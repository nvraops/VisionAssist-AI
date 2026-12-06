import { useCallback, useEffect, useState } from 'react';
import { logDebugError, logDebugEvent } from '../lib/debugLog';
import {
  checkDescribeRateLimit,
  loadDescribeTimestamps,
  recordDescribeRequest,
} from '../lib/rateLimit';
import type { SpeechLanguage } from '../lib/speechLocale';

export interface SceneDescriptionResult {
  description: string;
  language: SpeechLanguage;
}

export interface UseSceneDescribeResult {
  isAvailable: boolean;
  isDescribing: boolean;
  lastDescription: SceneDescriptionResult | null;
  error: string | null;
  remainingHourly: number;
  describeFrame: (
    video: HTMLVideoElement | null,
    language: SpeechLanguage,
  ) => Promise<{ description?: string; errorMessage?: string }>;
  clearDescription: () => void;
}

function captureJpegBase64(video: HTMLVideoElement): string | null {
  if (
    video.readyState < 2 ||
    video.videoWidth <= 0 ||
    video.videoHeight <= 0
  ) {
    return null;
  }

  const maxDim = 960;
  const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
  const width = Math.max(1, Math.round(video.videoWidth * scale));
  const height = Math.max(1, Math.round(video.videoHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return null;
  }

  ctx.drawImage(video, 0, 0, width, height);
  const dataUrl = canvas.toDataURL('image/jpeg', 0.76);
  return dataUrl.replace(/^data:image\/jpeg;base64,/, '');
}

export function useSceneDescribe(): UseSceneDescribeResult {
  const [isAvailable, setIsAvailable] = useState(false);
  const [isDescribing, setIsDescribing] = useState(false);
  const [lastDescription, setLastDescription] =
    useState<SceneDescriptionResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [remainingHourly, setRemainingHourly] = useState<number>(
    () => checkDescribeRateLimit(loadDescribeTimestamps()).remainingHourly,
  );

  useEffect(() => {
    let cancelled = false;

    const checkAvailability = async () => {
      try {
        const res = await fetch('/api/describe-scene', {
          method: 'GET',
          cache: 'no-store',
        });
        if (!res.ok) {
          if (!cancelled) {
            setIsAvailable(false);
          }
          return;
        }
        const data = (await res.json()) as { configured?: boolean };
        const configured = Boolean(data?.configured);
        if (!cancelled) {
          setIsAvailable(configured);
          logDebugEvent(
            'describe',
            `Vision AI endpoint ${configured ? 'configured' : 'disabled (hidden)'}`,
          );
        }
      } catch {
        if (!cancelled) {
          setIsAvailable(false);
        }
      }
    };

    void checkAvailability();
    return () => {
      cancelled = true;
    };
  }, []);

  const describeFrame = useCallback(
    async (
      video: HTMLVideoElement | null,
      language: SpeechLanguage,
    ): Promise<{ description?: string; errorMessage?: string }> => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        const msg =
          language === 'hi'
            ? 'दृश्य विवरण के लिए इंटरनेट कनेक्शन आवश्यक है।'
            : language === 'ta'
              ? 'காட்சி விளக்கத்திற்கு இணைய இணைப்பு தேவை.'
              : 'Describe Scene requires an internet connection.';
        setError(msg);
        logDebugError('describe', msg);
        return { errorMessage: msg };
      }

      const rateCheck = checkDescribeRateLimit(loadDescribeTimestamps());
      setRemainingHourly(rateCheck.remainingHourly);
      if (!rateCheck.allowed) {
        const msg =
          rateCheck.reason === 'hourly'
            ? language === 'hi'
              ? 'प्रति घंटे की सीमा पूरी हो गई है। कृपया बाद में प्रयास करें।'
              : language === 'ta'
                ? 'மணிநேர வரம்பு முடிந்துவிட்டது. சிறிது நேரம் கழித்து முயற்சிக்கவும்.'
                : `Hourly limit reached. Please wait about ${Math.ceil(rateCheck.waitSeconds / 60)} minutes.`
            : language === 'hi'
              ? `कृपया ${rateCheck.waitSeconds} सेकंड बाद फिर प्रयास करें।`
              : language === 'ta'
                ? `தயவுசெய்து ${rateCheck.waitSeconds} வினாடிகள் கழித்து மீண்டும் முயற்சிக்கவும்.`
                : `Please wait ${rateCheck.waitSeconds} seconds before describing another scene.`;
        setError(msg);
        logDebugEvent('describe', `Rate limited (${rateCheck.reason}, wait=${rateCheck.waitSeconds}s)`);
        return { errorMessage: msg };
      }

      if (!video) {
        const msg =
          language === 'hi'
            ? 'कैमरा चालू नहीं है।'
            : language === 'ta'
              ? 'கேமரா இயக்கப்படவில்லை.'
              : 'Camera is not active.';
        setError(msg);
        return { errorMessage: msg };
      }

      const imageBase64 = captureJpegBase64(video);
      if (!imageBase64) {
        const msg =
          language === 'hi'
            ? 'कैमरा फ़्रेम अभी तैयार नहीं है।'
            : language === 'ta'
              ? 'கேமரா காட்சி இன்னும் தயாராகவில்லை.'
              : 'Camera frame is not ready yet.';
        setError(msg);
        return { errorMessage: msg };
      }

      setIsDescribing(true);
      setError(null);
      logDebugEvent('describe', `Sending snapshot to /api/describe-scene (${language})`);

      try {
        const response = await fetch('/api/describe-scene', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ imageBase64, language }),
        });

        const payload = (await response.json().catch(() => ({}))) as {
          description?: string;
          error?: string;
        };

        if (!response.ok || !payload.description) {
          const msg =
            payload.error ||
            (language === 'hi'
              ? 'दृश्य विवरण सेवा उपलब्ध नहीं है।'
              : language === 'ta'
                ? 'காட்சி விளக்க சேவை இப்போது கிடைக்கவில்லை.'
                : 'Vision AI scene description is unavailable.');
          setError(msg);
          logDebugError('describe', `HTTP ${response.status}: ${msg}`);
          return { errorMessage: msg };
        }

        const updatedLimit = recordDescribeRequest();
        setRemainingHourly(updatedLimit.remainingHourly);
        setLastDescription({ description: payload.description, language });
        logDebugEvent(
          'describe',
          `Scene described (${updatedLimit.remainingHourly} left this hour)`,
        );
        return { description: payload.description };
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Failed to connect to Describe Scene service.';
        setError(msg);
        logDebugError('describe', msg);
        return { errorMessage: msg };
      } finally {
        setIsDescribing(false);
      }
    },
    [],
  );

  const clearDescription = useCallback(() => {
    setLastDescription(null);
    setError(null);
  }, []);

  return {
    isAvailable,
    isDescribing,
    lastDescription,
    error,
    remainingHourly,
    describeFrame,
    clearDescription,
  };
}
