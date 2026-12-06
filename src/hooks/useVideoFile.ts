import { useCallback, useEffect, useRef, useState } from 'react';
import { logDebugError, logDebugEvent } from '../lib/debugLog';

export const UNSUPPORTED_VIDEO_MESSAGE =
  "This video format isn't supported on this device. Try an MP4 (H.264) file.";

export interface UseVideoFileOptions {
  onSeekedOrPaused?: () => void;
  onFormatError?: (message: string) => void;
}

export interface UseVideoFileResult {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  fileName: string | null;
  objectUrl: string | null;
  isReady: boolean;
  isPlaying: boolean;
  isLooping: boolean;
  currentTime: number;
  duration: number;
  error: string | null;
  selectFile: (file: File | null) => void;
  togglePlayPause: () => Promise<void>;
  pause: () => void;
  seekTo: (seconds: number) => void;
  setLooping: (loop: boolean) => void;
  clearFile: () => void;
}

export function useVideoFile(
  options: UseVideoFileOptions = {},
): UseVideoFileResult {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const onSeekedOrPausedRef = useRef(options.onSeekedOrPaused);
  const onFormatErrorRef = useRef(options.onFormatError);

  const [fileName, setFileName] = useState<string | null>(null);
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLooping, setIsLooping] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const isLoopingRef = useRef(isLooping);

  useEffect(() => {
    isLoopingRef.current = isLooping;
  }, [isLooping]);

  useEffect(() => {
    onSeekedOrPausedRef.current = options.onSeekedOrPaused;
  }, [options.onSeekedOrPaused]);

  useEffect(() => {
    onFormatErrorRef.current = options.onFormatError;
  }, [options.onFormatError]);

  const revokeCurrentUrl = useCallback(() => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  }, []);

  const clearFile = useCallback(() => {
    const video = videoRef.current;
    if (video) {
      video.pause();
      video.removeAttribute('src');
      video.load();
    }
    revokeCurrentUrl();
    setFileName(null);
    setObjectUrl(null);
    setIsReady(false);
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    setError(null);
  }, [revokeCurrentUrl]);

  const selectFile = useCallback(
    (file: File | null) => {
      if (!file) {
        return;
      }

      const video = videoRef.current;
      if (video) {
        video.pause();
      }
      revokeCurrentUrl();

      const nextUrl = URL.createObjectURL(file);
      objectUrlRef.current = nextUrl;

      setFileName(file.name);
      setObjectUrl(nextUrl);
      setIsReady(false);
      setIsPlaying(false);
      setCurrentTime(0);
      setDuration(0);
      setError(null);

      logDebugEvent('video-file', `Selected file: ${file.name} (${file.size} bytes)`);
    },
    [revokeCurrentUrl],
  );

  const pause = useCallback(() => {
    const video = videoRef.current;
    if (video && !video.paused) {
      video.pause();
    }
  }, []);

  const togglePlayPause = useCallback(async () => {
    const video = videoRef.current;
    if (!video || !objectUrlRef.current) {
      return;
    }

    if (!video.paused) {
      video.pause();
      return;
    }

    setError(null);
    try {
      await video.play();
    } catch (err) {
      const isFormatErr =
        err instanceof DOMException && err.name === 'NotSupportedError';
      const msg = isFormatErr
        ? UNSUPPORTED_VIDEO_MESSAGE
        : err instanceof Error
          ? err.message
          : UNSUPPORTED_VIDEO_MESSAGE;
      setError(msg);
      setIsPlaying(false);
      logDebugError('video-file', msg);
      onFormatErrorRef.current?.(msg);
    }
  }, []);

  const seekTo = useCallback((seconds: number) => {
    const video = videoRef.current;
    if (!video || !Number.isFinite(seconds)) {
      return;
    }
    const clamped = Math.max(
      0,
      Math.min(video.duration || seconds, seconds),
    );
    video.currentTime = clamped;
    setCurrentTime(clamped);
  }, []);

  const setLooping = useCallback((loop: boolean) => {
    setIsLooping(loop);
    if (videoRef.current) {
      videoRef.current.loop = loop;
    }
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) {
      return;
    }

    const onLoadedData = () => {
      if (!objectUrlRef.current) return;
      setIsReady(true);
      setDuration(Number.isFinite(video.duration) ? video.duration : 0);
      setCurrentTime(video.currentTime || 0);
      logDebugEvent(
        'video-file',
        `Video ready (${video.videoWidth}x${video.videoHeight}, ${Math.round(video.duration || 0)}s)`,
      );
      onSeekedOrPausedRef.current?.();
    };

    const onTimeUpdate = () => {
      setCurrentTime(video.currentTime || 0);
    };

    const onPlay = () => {
      setIsPlaying(true);
      logDebugEvent('video-file', `Playback started at ${video.currentTime.toFixed(1)}s`);
    };

    const onPause = () => {
      setIsPlaying(false);
      setCurrentTime(video.currentTime || 0);
      if (objectUrlRef.current && video.readyState >= 2) {
        onSeekedOrPausedRef.current?.();
      }
    };

    const onSeeked = () => {
      setCurrentTime(video.currentTime || 0);
      if (objectUrlRef.current && video.readyState >= 2) {
        onSeekedOrPausedRef.current?.();
      }
    };

    const onEnded = () => {
      setIsPlaying(false);
    };

    const onError = () => {
      if (!objectUrlRef.current) return;
      setIsReady(false);
      setIsPlaying(false);
      setError(UNSUPPORTED_VIDEO_MESSAGE);
      logDebugError('video-file', UNSUPPORTED_VIDEO_MESSAGE);
      onFormatErrorRef.current?.(UNSUPPORTED_VIDEO_MESSAGE);
    };

    video.addEventListener('loadeddata', onLoadedData);
    video.addEventListener('timeupdate', onTimeUpdate);
    video.addEventListener('play', onPlay);
    video.addEventListener('pause', onPause);
    video.addEventListener('seeked', onSeeked);
    video.addEventListener('ended', onEnded);
    video.addEventListener('error', onError);

    if (objectUrl) {
      video.src = objectUrl;
      video.loop = isLoopingRef.current;
      video.load();
    }

    return () => {
      video.removeEventListener('loadeddata', onLoadedData);
      video.removeEventListener('timeupdate', onTimeUpdate);
      video.removeEventListener('play', onPlay);
      video.removeEventListener('pause', onPause);
      video.removeEventListener('seeked', onSeeked);
      video.removeEventListener('ended', onEnded);
      video.removeEventListener('error', onError);
    };
  }, [objectUrl]);

  useEffect(() => {
    return () => {
      revokeCurrentUrl();
    };
  }, [revokeCurrentUrl]);

  return {
    videoRef,
    fileName,
    objectUrl,
    isReady,
    isPlaying,
    isLooping,
    currentTime,
    duration,
    error,
    selectFile,
    togglePlayPause,
    pause,
    seekTo,
    setLooping,
    clearFile,
  };
}
