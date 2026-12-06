import type { HslColor } from './colorDetect';
import type { SpeechLanguage } from './speechLocale';

export type RupeeDenomination = 10 | 20 | 50 | 100 | 200 | 500 | 2000;

export interface CurrencyDetectionResult {
  denomination: RupeeDenomination | null;
  confidence: 'confirmed' | 'uncertain' | 'none';
  textEn: string;
  textHi: string;
  textTa: string;
  matchedSignal: string;
}

const DENOMINATION_HINDI: Record<RupeeDenomination, string> = {
  10: 'दस रुपये',
  20: 'बीस रुपये',
  50: 'पचास रुपये',
  100: 'सौ रुपये',
  200: 'दो सौ रुपये',
  500: 'पाँच सौ रुपये',
  2000: 'दो हज़ार रुपये',
};

const DENOMINATION_TAMIL: Record<RupeeDenomination, string> = {
  10: 'பத்து ரூபாய்',
  20: 'இருபது ரூபாய்',
  50: 'ஐம்பது ரூபாய்',
  100: 'நூறு ரூபாய்',
  200: 'இருநூறு ரூபாய்',
  500: 'ஐந்நூறு ரூபாய்',
  2000: 'இரண்டாயிரம் ரூபாய்',
};

const WORD_DENOMINATIONS: Array<{ pattern: RegExp; value: RupeeDenomination }> = [
  { pattern: /\bTWO\s+THOUSAND\b/, value: 2000 },
  { pattern: /\bFIVE\s+HUNDRED\b/, value: 500 },
  { pattern: /\bTWO\s+HUNDRED\b/, value: 200 },
  { pattern: /\b(?:ONE\s+)?HUNDRED\b/, value: 100 },
  { pattern: /\bFIFTY\b/, value: 50 },
  { pattern: /\bTWENTY\b/, value: 20 },
  { pattern: /\bTEN\b/, value: 10 },
];

const NUMBER_DENOMINATIONS: RupeeDenomination[] = [
  2000, 500, 200, 100, 50, 20, 10,
];

function hasCurrencyContext(upperText: string): boolean {
  return (
    upperText.includes('RUPEE') ||
    upperText.includes('RESERVE') ||
    upperText.includes('BANK') ||
    upperText.includes('INDIA') ||
    upperText.includes('GUARANTEED') ||
    upperText.includes('BHARAT') ||
    upperText.includes('₹')
  );
}

/**
 * Extracts a candidate Indian Rupee denomination from OCR text.
 */
export function extractRupeeFromOcr(rawText: string): {
  denomination: RupeeDenomination | null;
  hasContext: boolean;
} {
  const upper = rawText.toUpperCase();
  const hasContext = hasCurrencyContext(upper);

  for (const item of WORD_DENOMINATIONS) {
    if (item.pattern.test(upper)) {
      return { denomination: item.value, hasContext: true };
    }
  }

  for (const value of NUMBER_DENOMINATIONS) {
    const regex = new RegExp(`(?:₹\\s*)?\\b${value}\\b`);
    if (regex.test(upper)) {
      return { denomination: value, hasContext };
    }
  }

  return { denomination: null, hasContext };
}

/**
 * Matches distinctive Mahatma Gandhi (New) Series banknote colors as a secondary cue.
 */
export function guessRupeeByColor(hsl: HslColor): RupeeDenomination | null {
  const { h, s, l } = hsl;
  if (l < 0.18 || l > 0.85) {
    return null;
  }

  if (h >= 308 && h <= 345 && s >= 0.28) {
    return 2000; // Magenta
  }
  if (h >= 252 && h <= 295 && s >= 0.18) {
    return 100; // Lavender
  }
  if (h >= 182 && h <= 212 && s >= 0.26) {
    return 50; // Fluorescent blue
  }
  if (h >= 56 && h <= 82 && s >= 0.26) {
    return 20; // Greenish-yellow
  }
  if (h >= 34 && h <= 52 && s >= 0.36 && l >= 0.4) {
    return 200; // Bright yellow
  }
  if (h >= 14 && h <= 33 && s >= 0.24 && l >= 0.2 && l <= 0.48) {
    return 10; // Chocolate brown
  }

  return null;
}

export function identifyRupeeNote(params: {
  ocrText: string;
  ocrConfidence: number;
  hsl: HslColor | null;
}): CurrencyDetectionResult {
  const { ocrText, ocrConfidence, hsl } = params;
  const { denomination: ocrDenom, hasContext } = extractRupeeFromOcr(ocrText);
  const colorGuess = hsl ? guessRupeeByColor(hsl) : null;

  // Confirm only when OCR reads both the denomination and Indian currency context.
  if (ocrDenom !== null && ocrConfidence >= 45 && hasContext) {
    return {
      denomination: ocrDenom,
      confidence: 'confirmed',
      textEn: `Confirmed ${ocrDenom} rupee note`,
      textHi: `पुष्टि: ${DENOMINATION_HINDI[ocrDenom]} का नोट`,
      textTa: `உறுதிப்படுத்தப்பட்டது: ${DENOMINATION_TAMIL[ocrDenom]} நோட்டு`,
      matchedSignal: `ocr-confirmed(${ocrConfidence}%)`,
    };
  }

  // OCR saw a denomination number without RBI/Rupee text context -> clearly uncertain.
  if (ocrDenom !== null && ocrConfidence >= 45) {
    return {
      denomination: ocrDenom,
      confidence: 'uncertain',
      textEn: `Might be a ${ocrDenom} rupee note, please check with someone`,
      textHi: `यह ${DENOMINATION_HINDI[ocrDenom]} का नोट हो सकता है, कृपया किसी से जाँच करवा लें`,
      textTa: `இது ${DENOMINATION_TAMIL[ocrDenom]} நோட்டாக இருக்கலாம், தயவுசெய்து யாராவது ஒருவரிடம் சரிபார்க்கவும்`,
      matchedSignal: `ocr-unverified(${ocrConfidence}%)`,
    };
  }

  if (colorGuess !== null) {
    return {
      denomination: colorGuess,
      confidence: 'uncertain',
      textEn: `Might be a ${colorGuess} rupee note by color only, please check with someone`,
      textHi: `केवल रंग के आधार पर यह ${DENOMINATION_HINDI[colorGuess]} का नोट हो सकता है, कृपया किसी से जाँच करवा लें`,
      textTa: `நிறத்தின் அடிப்படையில் மட்டுமே இது ${DENOMINATION_TAMIL[colorGuess]} நோட்டாக இருக்கலாம், தயவுசெய்து யாராவது ஒருவரிடம் சரிபார்க்கவும்`,
      matchedSignal: `color-guess(h=${Math.round(hsl?.h ?? 0)})`,
    };
  }

  return {
    denomination: null,
    confidence: 'none',
    textEn: 'Could not identify a rupee note. Hold the note flat in good light.',
    textHi: 'रुपये का नोट पहचान में नहीं आया। नोट को अच्छी रोशनी में सीधा रखें।',
    textTa: 'ரூபாய் நோட்டை அடையாளம் காண முடியவில்லை. நல்ல வெளிச்சத்தில் நோட்டை நேராக பிடிக்கவும்.',
    matchedSignal: 'none',
  };
}

export function formatCurrencyResult(
  result: CurrencyDetectionResult,
  lang: SpeechLanguage,
): string {
  if (lang === 'hi') return result.textHi;
  if (lang === 'ta') return result.textTa;
  return result.textEn;
}
