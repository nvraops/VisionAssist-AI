import { type ReactNode, useEffect, useRef } from 'react';
import type { SpatialDetection } from '../lib/spatial';

interface CameraProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  isActive: boolean;
  isStarting: boolean;
  detections: SpatialDetection[];
  mirrored?: boolean;
  autoPlay?: boolean;
  muted?: boolean;
  placeholderTitle?: string;
  placeholderHint?: string;
  videoAriaLabel?: string;
  children?: ReactNode;
}

export function Camera({
  videoRef,
  isActive,
  isStarting,
  detections,
  mirrored = false,
  autoPlay = true,
  muted = true,
  placeholderTitle,
  placeholderHint = 'Tap the large Start Look Around button below to begin detecting objects around you.',
  videoAriaLabel = 'Live rear camera view',
  children,
}: CameraProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    const video = videoRef.current;
    if (!canvas || !container || !video) return;

    const drawBoxes = () => {
      const rect = container.getBoundingClientRect();
      const displayW = Math.max(1, Math.round(rect.width));
      const displayH = Math.max(1, Math.round(rect.height));

      if (canvas.width !== displayW || canvas.height !== displayH) {
        canvas.width = displayW;
        canvas.height = displayH;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.clearRect(0, 0, displayW, displayH);

      if (!isActive || video.videoWidth === 0 || video.videoHeight === 0) {
        return;
      }

      // Compute exact rendered video rectangle inside `object-fit: contain`.
      const videoAspect = video.videoWidth / video.videoHeight;
      const boxAspect = displayW / displayH;

      let renderW = displayW;
      let renderH = displayH;
      let offsetX = 0;
      let offsetY = 0;

      if (boxAspect > videoAspect) {
        renderH = displayH;
        renderW = displayH * videoAspect;
        offsetX = (displayW - renderW) / 2;
      } else {
        renderW = displayW;
        renderH = displayW / videoAspect;
        offsetY = (displayH - renderH) / 2;
      }

      const scaleX = renderW / video.videoWidth;
      const scaleY = renderH / video.videoHeight;

      ctx.font = '700 15px system-ui, -apple-system, sans-serif';
      ctx.textBaseline = 'top';

      for (const det of detections) {
        const [bx, by, bw, bh] = det.bbox;
        const rawX = mirrored ? video.videoWidth - (bx + bw) : bx;
        const x = offsetX + rawX * scaleX;
        const y = offsetY + by * scaleY;
        const w = bw * scaleX;
        const h = bh * scaleY;

        const isNear = det.distance === 'near';
        const strokeColor = isNear ? '#FFD60A' : '#38BDF8';
        const fillTint = isNear
          ? 'rgba(255, 214, 10, 0.14)'
          : 'rgba(56, 189, 248, 0.10)';

        ctx.fillStyle = fillTint;
        ctx.fillRect(x, y, w, h);

        ctx.lineWidth = isNear ? 3.5 : 2.5;
        ctx.strokeStyle = strokeColor;
        ctx.strokeRect(x, y, w, h);

        const confidencePct = Math.round(det.score * 100);
        const labelText = `${det.label} ${confidencePct}% • ${det.position} • ${det.distance}`;

        const textMetrics = ctx.measureText(labelText);
        const padX = 8;
        const padY = 5;
        const pillW = Math.min(displayW - 8, textMetrics.width + padX * 2);
        const pillH = 26;
        const pillX = Math.max(4, Math.min(x, displayW - pillW - 4));
        const pillY = y >= pillH + 4 ? y - pillH - 2 : y + 4;

        ctx.fillStyle = strokeColor;
        ctx.fillRect(pillX, pillY, pillW, pillH);

        ctx.fillStyle = '#09090B';
        ctx.fillText(labelText, pillX + padX, pillY + padY);
      }
    };

    drawBoxes();

    const observer = new ResizeObserver(() => {
      drawBoxes();
    });
    observer.observe(container);
    video.addEventListener('loadedmetadata', drawBoxes);
    video.addEventListener('resize', drawBoxes);

    return () => {
      observer.disconnect();
      video.removeEventListener('loadedmetadata', drawBoxes);
      video.removeEventListener('resize', drawBoxes);
    };
  }, [detections, isActive, mirrored, videoRef]);

  return (
    <main className="camera-stage" ref={containerRef}>
      <video
        ref={videoRef}
        className={`camera-video ${isActive ? 'is-visible' : ''} ${mirrored ? 'is-mirrored' : ''}`}
        playsInline
        autoPlay={autoPlay}
        muted={muted}
        aria-label={videoAriaLabel}
      />
      <canvas
        ref={canvasRef}
        className="camera-overlay"
        aria-hidden="true"
      />

      {!isActive && (
        <div className="camera-placeholder">
          <div className="camera-placeholder-icon" aria-hidden="true">
            ◎
          </div>
          <p className="camera-placeholder-title">
            {placeholderTitle ??
              (isStarting ? 'Connecting to rear camera…' : 'Camera is stopped')}
          </p>
          <p className="camera-placeholder-hint">{placeholderHint}</p>
        </div>
      )}

      {children}
    </main>
  );
}
