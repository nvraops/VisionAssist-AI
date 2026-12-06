import { BUILD_STAMP } from '../lib/buildInfo';
import type { AppSettings, SpeechRatePreset } from '../lib/settings';
import type { SpeechLanguage } from '../lib/speechLocale';

interface SettingsPanelProps {
  isOpen: boolean;
  settings: AppSettings;
  onChangeSpeechRate: (rate: SpeechRatePreset) => void;
  onChangeSpeechLanguage: (lang: SpeechLanguage) => void;
  onToggleVibration: () => void;
  onClose: () => void;
}

const RATE_OPTIONS: Array<{ value: SpeechRatePreset; label: string }> = [
  { value: 'slow', label: 'Slow' },
  { value: 'normal', label: 'Normal' },
  { value: 'fast', label: 'Fast' },
];

const SPEECH_LANGUAGE_OPTIONS: Array<{
  value: SpeechLanguage;
  label: string;
  ariaLabel: string;
}> = [
  { value: 'en', label: 'English', ariaLabel: 'English' },
  { value: 'hi', label: 'हिन्दी (Hindi)', ariaLabel: 'Hindi' },
  { value: 'ta', label: 'தமிழ் (Tamil)', ariaLabel: 'Tamil' },
];

export function SettingsPanel({
  isOpen,
  settings,
  onChangeSpeechRate,
  onChangeSpeechLanguage,
  onToggleVibration,
  onClose,
}: SettingsPanelProps) {
  if (!isOpen) {
    return null;
  }

  return (
    <section
      id="settings-panel"
      className="settings-panel"
      aria-label="Speech and vibration settings"
    >
      <div className="settings-header">
        <span className="settings-title">Settings • {BUILD_STAMP}</span>
        <button
          type="button"
          className="btn-mini"
          onClick={onClose}
          aria-label="Close settings"
        >
          Close
        </button>
      </div>

      <div className="settings-row">
        <span className="settings-label">Speech Rate</span>
        <div
          className="settings-rate-group"
          role="group"
          aria-label="Speech rate"
        >
          {RATE_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              className={`btn-setting ${settings.speechRate === option.value ? 'is-selected' : ''}`}
              aria-pressed={settings.speechRate === option.value}
              aria-label={`Set speech rate to ${option.label}`}
              onClick={() => onChangeSpeechRate(option.value)}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      <div className="settings-row">
        <span className="settings-label">Speech Language</span>
        <div
          className="settings-rate-group"
          role="group"
          aria-label="Speech output language"
        >
          {SPEECH_LANGUAGE_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              className={`btn-setting ${settings.speechLanguage === option.value ? 'is-selected' : ''}`}
              aria-pressed={settings.speechLanguage === option.value}
              aria-label={`Set speech output language to ${option.ariaLabel}`}
              onClick={() => onChangeSpeechLanguage(option.value)}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      <div className="settings-row">
        <span className="settings-label">Haptic Vibration</span>
        <button
          type="button"
          className={`btn-setting ${settings.vibrationEnabled ? 'is-selected' : ''}`}
          aria-pressed={settings.vibrationEnabled}
          aria-label={`Vibration ${settings.vibrationEnabled ? 'enabled' : 'disabled'}. Tap to toggle`}
          onClick={onToggleVibration}
        >
          {settings.vibrationEnabled ? 'Vibration: On' : 'Vibration: Off'}
        </button>
      </div>
    </section>
  );
}
