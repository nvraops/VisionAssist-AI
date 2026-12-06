import type { SpeechLanguage } from './speechLocale';

export type SpeechRatePreset = 'slow' | 'normal' | 'fast';

export interface AppSettings {
  speechRate: SpeechRatePreset;
  vibrationEnabled: boolean;
  speechLanguage: SpeechLanguage;
}

export const SETTINGS_STORAGE_KEY = 'visionassist_settings';

export const SPEECH_RATE_VALUES: Record<SpeechRatePreset, number> = {
  slow: 0.8,
  normal: 1.05,
  fast: 1.3,
};

export const DEFAULT_SETTINGS: AppSettings = {
  speechRate: 'normal',
  vibrationEnabled: true,
  speechLanguage: 'en',
};

export function loadSettings(): AppSettings {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return DEFAULT_SETTINGS;
    }
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) {
      return DEFAULT_SETTINGS;
    }
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    const speechRate: SpeechRatePreset =
      parsed.speechRate === 'slow' ||
      parsed.speechRate === 'normal' ||
      parsed.speechRate === 'fast'
        ? parsed.speechRate
        : DEFAULT_SETTINGS.speechRate;
    const vibrationEnabled =
      typeof parsed.vibrationEnabled === 'boolean'
        ? parsed.vibrationEnabled
        : DEFAULT_SETTINGS.vibrationEnabled;
    const speechLanguage: SpeechLanguage =
      parsed.speechLanguage === 'hi' ||
      parsed.speechLanguage === 'ta' ||
      parsed.speechLanguage === 'en'
        ? parsed.speechLanguage
        : DEFAULT_SETTINGS.speechLanguage;

    return { speechRate, vibrationEnabled, speechLanguage };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return;
    }
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors in private browsing or restricted storage.
  }
}

export function vibrateIfEnabled(
  enabled: boolean,
  pattern: number | number[],
): void {
  if (!enabled || typeof navigator === 'undefined') {
    return;
  }
  try {
    navigator.vibrate?.(pattern);
  } catch {
    // Ignore unsupported or blocked vibration calls.
  }
}
