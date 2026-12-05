import type { AppSettings, SpeechRatePreset } from '../lib/settings';

interface SettingsPanelProps {
  isOpen: boolean;
  settings: AppSettings;
  onChangeSpeechRate: (rate: SpeechRatePreset) => void;
  onToggleVibration: () => void;
  onClose: () => void;
}

const RATE_OPTIONS: Array<{ value: SpeechRatePreset; label: string }> = [
  { value: 'slow', label: 'Slow' },
  { value: 'normal', label: 'Normal' },
  { value: 'fast', label: 'Fast' },
];

export function SettingsPanel({
  isOpen,
  settings,
  onChangeSpeechRate,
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
        <span className="settings-title">Settings</span>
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
