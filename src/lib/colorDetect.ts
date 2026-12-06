import type { SpeechLanguage } from './speechLocale';

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface HslColor {
  h: number;
  s: number;
  l: number;
}

export interface ClassifiedColor extends RgbColor, HslColor {
  hex: string;
  nameEn: string;
  nameHi: string;
  nameTa: string;
}

function toHexByte(value: number): string {
  return Math.max(0, Math.min(255, Math.round(value)))
    .toString(16)
    .padStart(2, '0')
    .toUpperCase();
}

export function rgbToHsl(r: number, g: number, b: number): HslColor {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;

  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const delta = max - min;
  const l = (max + min) / 2;

  if (delta === 0) {
    return { h: 0, s: 0, l };
  }

  const s = l > 0.5 ? delta / (2 - max - min) : delta / (max + min);

  let h: number;
  switch (max) {
    case rn:
      h = (gn - bn) / delta + (gn < bn ? 6 : 0);
      break;
    case gn:
      h = (bn - rn) / delta + 2;
      break;
    default:
      h = (rn - gn) / delta + 4;
      break;
  }

  return { h: (h * 60) % 360, s, l };
}

export function classifyRgbColor(r: number, g: number, b: number): ClassifiedColor {
  const { h, s, l } = rgbToHsl(r, g, b);
  const hex = `#${toHexByte(r)}${toHexByte(g)}${toHexByte(b)}`;

  let nameEn: string;
  let nameHi: string;
  let nameTa: string;

  if (l < 0.14) {
    nameEn = 'black';
    nameHi = 'काला';
    nameTa = 'கருப்பு';
  } else if (l > 0.86 && s < 0.2) {
    nameEn = 'white';
    nameHi = 'सफ़ेद';
    nameTa = 'வெள்ளை';
  } else if (s < 0.14) {
    if (l < 0.35) {
      nameEn = 'dark gray';
      nameHi = 'गहरा स्लेटी';
      nameTa = 'அடர் சாம்பல்';
    } else if (l > 0.68) {
      nameEn = 'light gray';
      nameHi = 'हल्का स्लेटी';
      nameTa = 'வெளிர் சாம்பல்';
    } else {
      nameEn = 'gray';
      nameHi = 'स्लेटी';
      nameTa = 'சாம்பல்';
    }
  } else if (h >= 12 && h <= 45 && l < 0.42) {
    nameEn = 'brown';
    nameHi = 'भूरा';
    nameTa = 'பழுப்பு';
  } else if (h >= 25 && h <= 55 && l > 0.72 && s < 0.55) {
    nameEn = 'beige';
    nameHi = 'हल्का बादामी';
    nameTa = 'பழுப்பு வெள்ளை';
  } else if ((h >= 315 || h < 18) && l > 0.62) {
    nameEn = 'pink';
    nameHi = 'गुलाबी';
    nameTa = 'இளஞ்சிவப்பு';
  } else if (h < 15 || h >= 345) {
    nameEn = l < 0.32 ? 'dark red' : 'red';
    nameHi = l < 0.32 ? 'गहरा लाल' : 'लाल';
    nameTa = l < 0.32 ? 'அடர் சிவப்பு' : 'சிவப்பு';
  } else if (h < 42) {
    nameEn = 'orange';
    nameHi = 'नारंगी';
    nameTa = 'ஆரஞ்சு';
  } else if (h < 68) {
    nameEn = l > 0.68 ? 'light yellow' : 'yellow';
    nameHi = l > 0.68 ? 'हल्का पीला' : 'पीला';
    nameTa = l > 0.68 ? 'வெளிர் மஞ்சள்' : 'மஞ்சள்';
  } else if (h < 160) {
    if (l < 0.3) {
      nameEn = 'dark green';
      nameHi = 'गहरा हरा';
      nameTa = 'அடர் பச்சை';
    } else if (l > 0.68) {
      nameEn = 'light green';
      nameHi = 'हल्का हरा';
      nameTa = 'வெளிர் பச்சை';
    } else {
      nameEn = 'green';
      nameHi = 'हरा';
      nameTa = 'பச்சை';
    }
  } else if (h < 195) {
    nameEn = 'teal';
    nameHi = 'नीला-हरा';
    nameTa = 'நீலப் பச்சை';
  } else if (h < 252) {
    if (l < 0.3) {
      nameEn = 'dark blue';
      nameHi = 'गहरा नीला';
      nameTa = 'அடர் நீலம்';
    } else if (l > 0.68) {
      nameEn = 'light blue';
      nameHi = 'हल्का नीला';
      nameTa = 'வெளிர் நீலம்';
    } else {
      nameEn = 'blue';
      nameHi = 'नीला';
      nameTa = 'நீலம்';
    }
  } else if (h < 295) {
    nameEn = 'purple';
    nameHi = 'बैंगनी';
    nameTa = 'ஊதா';
  } else {
    nameEn = 'magenta';
    nameHi = 'गहरा गुलाबी';
    nameTa = 'அடர் இளஞ்சிவப்பு';
  }

  return {
    r: Math.round(r),
    g: Math.round(g),
    b: Math.round(b),
    h,
    s,
    l,
    hex,
    nameEn,
    nameHi,
    nameTa,
  };
}

export function formatColorAnnouncement(
  color: ClassifiedColor,
  lang: SpeechLanguage,
): string {
  if (lang === 'hi') {
    return `सामने रंग ${color.nameHi} है`;
  }
  if (lang === 'ta') {
    return `நடுவில் உள்ள நிறம் ${color.nameTa}`;
  }
  return `Center color is ${color.nameEn}`;
}

/**
 * Samples the center 16% region of the active video frame and classifies its dominant color.
 */
export function sampleCenterColor(video: HTMLVideoElement): ClassifiedColor | null {
  if (
    video.readyState < 2 ||
    video.videoWidth <= 0 ||
    video.videoHeight <= 0
  ) {
    return null;
  }

  const sampleSize = 32;
  const cropW = Math.max(8, Math.round(video.videoWidth * 0.16));
  const cropH = Math.max(8, Math.round(video.videoHeight * 0.16));
  const sx = Math.floor((video.videoWidth - cropW) / 2);
  const sy = Math.floor((video.videoHeight - cropH) / 2);

  const canvas = document.createElement('canvas');
  canvas.width = sampleSize;
  canvas.height = sampleSize;

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return null;
  }

  ctx.drawImage(video, sx, sy, cropW, cropH, 0, 0, sampleSize, sampleSize);
  const { data } = ctx.getImageData(0, 0, sampleSize, sampleSize);

  const pixelCount = sampleSize * sampleSize;
  let totalR = 0;
  let totalG = 0;
  let totalB = 0;

  for (let i = 0; i < data.length; i += 4) {
    totalR += data[i];
    totalG += data[i + 1];
    totalB += data[i + 2];
  }

  return classifyRgbColor(
    totalR / pixelCount,
    totalG / pixelCount,
    totalB / pixelCount,
  );
}
