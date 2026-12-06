export type VoiceCommand =
  | 'look-around'
  | 'read'
  | 'capture'
  | 'stop'
  | 'english'
  | 'tamil'
  | 'color'
  | 'currency'
  | 'describe';

/**
 * Parses a recognized speech transcript into a supported VisionAssist command,
 * returning null if no known command matches.
 */
export function parseVoiceCommand(transcript: string): VoiceCommand | null {
  const normalized = transcript.toLowerCase().trim();
  if (!normalized) {
    return null;
  }

  if (/\bstop\b/.test(normalized)) {
    return 'stop';
  }
  if (/\bcapture\b/.test(normalized)) {
    return 'capture';
  }
  if (/\blook\s*around\b/.test(normalized)) {
    return 'look-around';
  }
  if (/\bread(?:\s+text)?\b/.test(normalized)) {
    return 'read';
  }
  if (/\benglish\b/.test(normalized)) {
    return 'english';
  }
  if (/\btamil\b/.test(normalized) || transcript.includes('தமிழ்')) {
    return 'tamil';
  }
  if (/\bcolou?r\b/.test(normalized)) {
    return 'color';
  }
  if (/\b(?:rupee|currency|money|note)\b/.test(normalized)) {
    return 'currency';
  }
  if (/\bdescribe(?:\s+scene)?\b/.test(normalized)) {
    return 'describe';
  }

  return null;
}
