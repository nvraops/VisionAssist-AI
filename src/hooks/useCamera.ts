import { useCallback, useEffect, useRef, useState } from 'react';
import { logDebugError, logDebugEvent } from '../lib/debugLog';

export interface CameraDimensions {
  width: number;
  height: number;
}

export interface UseCameraResult {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  isActive: boolean;
  isStarting: boolean;
  error: string | null;
  dimensions: CameraDimensions;
  startCamera: () => Promise<boolean>;
  stopCamera: () => void;
}

function formatCameraError(err: unknown): string {
  if (typeof window !== 'undefined' && !window.isSecureContext) {
    return 'Camera access requires HTTPS or localhost. Open this app over HTTPS to use the camera.';
  }

  if (err instanceof DOMException) {
    switch (err.name) {
      case 'NotAllowedError':
      case 'PermissionDeniedError':
        return 'Camera permission was denied. Please allow camera access in your browser settings and try again.';
      case 'NotFoundError':
      case 'DevicesNotFoundError':
        return 'No camera was found on this device.';
      case 'NotReadableError':
      case 'TrackStartError':
        return 'The camera is already in use by another application.';
      case 'OverconstrainedError':
        return 'Unable to open the rear camera with the requested resolution.';
      default:
        return err.message || 'Failed to access the camera.';
    }
  }

  if (err instanceof Error) {
    return err.message;
  }
  return 'Failed to access the camera.';
}

export function useCamera(): UseCameraResult {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const requestIdRef = useRef(0);

  const [isActive, setIsActive] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dimensions, setDimensions] = useState<CameraDimensions>({
    width: 0,
    height: 0,
  });

  const stopTracks = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const stopCamera = useCallback(() => {
    requestIdRef.current += 1;
    stopTracks();
    setIsActive(false);
    setIsStarting(false);
    setDimensions({ width: 0, height: 0 });
    logDebugEvent('camera', 'Camera stopped');
  }, [stopTracks]);

  const startCamera = useCallback(async (): Promise<boolean> => {
    if (streamRef.current) {
      setIsActive(true);
      return true;
    }

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      setError(formatCameraError(new Error('Camera API is unavailable in this browser.')));
      return false;
    }

    const requestId = ++requestIdRef.current;
    setIsStarting(true);
    setError(null);

    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
      } catch (constraintErr) {
        if (
          constraintErr instanceof DOMException &&
          constraintErr.name === 'OverconstrainedError'
        ) {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: 'environment' },
            audio: false,
          });
        } else {
          throw constraintErr;
        }
      }

      if (requestId !== requestIdRef.current) {
        for (const track of stream.getTracks()) {
          track.stop();
        }
        return false;
      }

      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) {
        stopTracks();
        setIsStarting(false);
        setError('Video element is not mounted.');
        return false;
      }

      video.srcObject = stream;

      await new Promise<void>((resolve, reject) => {
        const onLoadedMetadata = () => {
          cleanupListeners();
          resolve();
        };
        const onError = () => {
          cleanupListeners();
          reject(new Error('Failed to load camera video stream.'));
        };
        const cleanupListeners = () => {
          video.removeEventListener('loadedmetadata', onLoadedMetadata);
          video.removeEventListener('error', onError);
        };

        if (video.readyState >= 1) {
          resolve();
          return;
        }
        video.addEventListener('loadedmetadata', onLoadedMetadata);
        video.addEventListener('error', onError);
      });

      if (requestId !== requestIdRef.current) {
        stopTracks();
        return false;
      }

      await video.play();

      if (requestId !== requestIdRef.current) {
        stopTracks();
        return false;
      }

      const width = video.videoWidth || 640;
      const height = video.videoHeight || 480;
      setDimensions({ width, height });
      setIsActive(true);
      setIsStarting(false);
      logDebugEvent('camera', `Rear camera active (${width}x${height})`);
      return true;
    } catch (err) {
      if (requestId !== requestIdRef.current) {
        return false;
      }
      stopTracks();
      setIsActive(false);
      setIsStarting(false);
      const formatted = formatCameraError(err);
      logDebugError('camera', formatted);
      setError(formatted);
      return false;
    }
  }, [stopTracks]);

  useEffect(() => {
    return () => {
      requestIdRef.current += 1;
      stopTracks();
    };
  }, [stopTracks]);

  return {
    videoRef,
    isActive,
    isStarting,
    error,
    dimensions,
    startCamera,
    stopCamera,
  };
}
