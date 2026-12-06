const LOW_PERCENTILE = 0.02;
const HIGH_PERCENTILE = 0.98;
const MIN_DYNAMIC_RANGE = 16;
const CONTRAST_FACTOR = 1.35;

/**
 * Converts RGBA pixel data in-place to high-contrast grayscale using
 * percentile auto-leveling followed by linear contrast enhancement.
 */
export function preprocessImageData(data: Uint8ClampedArray): Uint8ClampedArray {
  const pixelCount = Math.floor(data.length / 4);
  if (pixelCount === 0) {
    return data;
  }

  const luminance = new Uint8Array(pixelCount);
  const histogram = new Uint32Array(256);

  for (let i = 0, p = 0; p < pixelCount; i += 4, p += 1) {
    const lum = Math.round(
      0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2],
    );
    luminance[p] = lum;
    histogram[lum] += 1;
  }

  const lowTarget = Math.max(1, Math.floor(pixelCount * LOW_PERCENTILE));
  const highTarget = Math.max(1, Math.ceil(pixelCount * HIGH_PERCENTILE));

  let cumulative = 0;
  let lowBound = 0;
  for (let bin = 0; bin < 256; bin += 1) {
    cumulative += histogram[bin];
    if (cumulative >= lowTarget) {
      lowBound = bin;
      break;
    }
  }

  cumulative = 0;
  let highBound = 255;
  for (let bin = 0; bin < 256; bin += 1) {
    cumulative += histogram[bin];
    if (cumulative >= highTarget) {
      highBound = bin;
      break;
    }
  }

  const range = highBound - lowBound;
  const shouldStretch = range >= MIN_DYNAMIC_RANGE;

  for (let i = 0, p = 0; p < pixelCount; i += 4, p += 1) {
    let val = luminance[p];

    if (shouldStretch) {
      val = ((val - lowBound) * 255) / range;
    }

    val = (val - 128) * CONTRAST_FACTOR + 128;
    const clamped = val < 0 ? 0 : val > 255 ? 255 : Math.round(val);

    data[i] = clamped;
    data[i + 1] = clamped;
    data[i + 2] = clamped;
    data[i + 3] = 255;
  }

  return data;
}

/**
 * Grabs the current frame from a live video element and returns an offscreen
 * canvas preprocessed for OCR (grayscale + contrast enhancement).
 */
export function captureAndPreprocessFrame(
  video: HTMLVideoElement,
): HTMLCanvasElement | null {
  if (
    video.readyState < 2 ||
    video.videoWidth <= 0 ||
    video.videoHeight <= 0
  ) {
    return null;
  }

  const canvas = document.createElement('canvas');
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return null;
  }

  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  preprocessImageData(imageData.data);
  ctx.putImageData(imageData, 0, 0);

  return canvas;
}
