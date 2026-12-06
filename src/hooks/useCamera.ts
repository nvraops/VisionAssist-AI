import { useCallback, useEffect, useRef, useState } from 'react';
import { logDebugError, logDebugEvent } from '../lib/debugLog';

export type CameraFacingMode = 'environment' | 'user';

export interface CameraDimensions {
  width: number;
  height: number;
}

export interface UseCameraResult {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  isActive: boolean;
  isStarting: boolean;
  facingMode: CameraFacingMode;
  error: string | null;
  errorRef: React.RefObject<string | null>;
  dimensions: CameraDimensions;
  startCamera: (overrideFacingMode?: CameraFacingMode) => Promise<boolean>;
  stopCamera: () => void;
  switchFacingMode: () => Promise<boolean>;
}

function formatCameraError(err: unknown): string {
  if (typeof window !== 'undefined' && !window.isSecureContext) {
    return 'Camera access requires HTTPS or localhost. Open the HTTPS app URL, then tap Start again.';
  }

  if (err instanceof DOMException) {
    switch (err.name) {
      case 'NotAllowedError':
      case 'PermissionDeniedError':
        return 'Camera permission was denied. Allow camera access in your browser site settings, then tap Start again.';
      case 'NotFoundError':
      case 'DevicesNotFoundError':
        return 'No camera was found on this device. Connect a camera or switch source to Video File.';
      case 'NotReadableError':
      case 'TrackStartError':
        return 'The camera is already in use by another app. Close other camera or video apps, then try again.';
      case 'OverconstrainedError':
        return 'Requested camera is unavailable on this device. Try switching between front and rear camera.';
      default:
        return err.message || 'Failed to access the camera. Check permissions and try again.';
    }
  }

  if (err instanceof Error) {
    return err.message;
  }
  return 'Failed to access the camera. Check permissions and try again.';
}

export function useCamera(): UseCameraResult {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const requestIdRef = useRef(0);

  const [isActive, setIsActive] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [facingMode, setFacingMode] = useState<CameraFacingMode>('environment');
  const [error, setError] = useState<string | null>(null);
  const errorRef = useRef<string | null>(null);
  const [dimensions, setDimensions] = useState<CameraDimensions>({
    width: 0,
    height: 0,
  });
  const facingModeRef = useRef<CameraFacingMode>(facingMode);

  useEffect(() => {
    facingModeRef.current = facingMode;
  }, [facingMode]);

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

  const startCamera = useCallback(
    async (overrideFacingMode?: CameraFacingMode): Promise<boolean> => {
      const targetFacing = overrideFacingMode ?? facingModeRef.current;

      if (streamRef.current && !overrideFacingMode) {
        setIsActive(true);
        return true;
      }

      if (streamRef.current && overrideFacingMode) {
        stopTracks();
      }

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        const msg = formatCameraError(
          new Error('Camera API is unavailable in this browser. Try Chrome or Safari over HTTPS, or switch source to Video File.'),
        );
        logDebugError('camera', msg);
        errorRef.current = msg;
        setError(msg);
        return false;
      }

      const requestId = ++requestIdRef.current;
      setIsStarting(true);
      errorRef.current = null;
      setError(null);

      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: targetFacing },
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
              video: { facingMode: targetFacing },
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
        logDebugEvent(
          'camera',
          `Active camera: ${targetFacing === 'environment' ? 'rear (environment)' : 'front (user, mirrored)'} (${width}x${height})`,
        );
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
        errorRef.current = formatted;
        setError(formatted);
        return false;
      }
    },
    [stopTracks],
  );

  const switchFacingMode = useCallback(async (): Promise<boolean> => {
    const nextFacing: CameraFacingMode =
      facingModeRef.current === 'environment' ? 'user' : 'environment';
    setFacingMode(nextFacing);
    facingModeRef.current = nextFacing;
    logDebugEvent(
      'camera',
      `Switching camera to ${nextFacing === 'environment' ? 'rear' : 'front'}`,
    );
    if (streamRef.current || isActive) {
      return startCamera(nextFacing);
    }
    return true;
  }, [isActive, startCamera]);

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
    facingMode,
    error,
    errorRef,
    dimensions,
    startCamera,
    stopCamera,
    switchFacingMode,
  };
}
