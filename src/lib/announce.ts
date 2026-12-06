import type { SpatialDetection } from './spatial';
import { formatSpatialAnnouncement, type SpeechLanguage } from './speechLocale';

export interface AnnouncementTrackerOptions {
  /** Minimum milliseconds before the same object label can be announced again. */
  cooldownMs?: number;
  /** How long an object can briefly flicker out of view without counting as newly appeared. */
  absenceGraceMs?: number;
  /** Maximum number of new objects to announce in a single frame cycle. */
  maxPerCycle?: number;
}

const DEFAULT_COOLDOWN_MS = 5000;
const DEFAULT_ABSENCE_GRACE_MS = 900;
const DEFAULT_MAX_PER_CYCLE = 2;

/**
 * Formats a spatial detection into a concise spoken announcement.
 */
export function formatAnnouncement(
  detection: SpatialDetection,
  lang: SpeechLanguage = 'en',
): string {
  return formatSpatialAnnouncement(detection, lang);
}

/**
 * Tracks visible object labels across frames so only newly appeared objects
 * are announced, subject to a per-label cooldown.
 */
export class AnnouncementTracker {
  private readonly cooldownMs: number;
  private readonly absenceGraceMs: number;
  private readonly maxPerCycle: number;

  private activeLabels = new Set<string>();
  private lastSeenAt = new Map<string, number>();
  private lastSpokenAt = new Map<string, number>();

  constructor(options: AnnouncementTrackerOptions = {}) {
    this.cooldownMs = options.cooldownMs ?? DEFAULT_COOLDOWN_MS;
    this.absenceGraceMs = options.absenceGraceMs ?? DEFAULT_ABSENCE_GRACE_MS;
    this.maxPerCycle = options.maxPerCycle ?? DEFAULT_MAX_PER_CYCLE;
  }

  /**
   * Evaluates the current frame's detections and returns phrases to speak
   * for newly appeared objects that have cleared their per-label cooldown.
   */
  evaluate(
    detections: SpatialDetection[],
    now = Date.now(),
    lang: SpeechLanguage = 'en',
  ): string[] {
    // Expire labels that have been absent longer than the grace window.
    for (const label of Array.from(this.activeLabels)) {
      const lastSeen = this.lastSeenAt.get(label) ?? 0;
      if (now - lastSeen > this.absenceGraceMs) {
        this.activeLabels.delete(label);
      }
    }

    // Deduplicate by label within this frame (already sorted by priority).
    const bestByLabel = new Map<string, SpatialDetection>();
    for (const det of detections) {
      if (!bestByLabel.has(det.label)) {
        bestByLabel.set(det.label, det);
      }
    }

    const toSpeak: SpatialDetection[] = [];

    for (const [label, det] of bestByLabel) {
      const wasActive = this.activeLabels.has(label);
      this.activeLabels.add(label);
      this.lastSeenAt.set(label, now);

      if (wasActive) {
        continue;
      }

      const lastSpoken = this.lastSpokenAt.get(label);
      if (lastSpoken !== undefined && now - lastSpoken < this.cooldownMs) {
        continue;
      }

      if (toSpeak.length < this.maxPerCycle) {
        toSpeak.push(det);
        this.lastSpokenAt.set(label, now);
      }
    }

    return toSpeak.map((det) => formatAnnouncement(det, lang));
  }

  /**
   * Clears tracked active objects and cooldowns (e.g., when stopping camera).
   */
  reset(): void {
    this.activeLabels.clear();
    this.lastSeenAt.clear();
    this.lastSpokenAt.clear();
  }
}

export const OBSTACLE_ALERT_COOLDOWN_MS = 3000;

/**
 * Rate-limits obstacle alerts so "Object very close ahead" does not repeat
 * more frequently than the configured cooldown window.
 */
export class ObstacleAlertTracker {
  private readonly cooldownMs: number;
  private lastAlertAt: number | undefined;

  constructor(cooldownMs = OBSTACLE_ALERT_COOLDOWN_MS) {
    this.cooldownMs = cooldownMs;
  }

  shouldAlert(hasObstacle: boolean, now = Date.now()): boolean {
    if (!hasObstacle) {
      return false;
    }
    if (
      this.lastAlertAt !== undefined &&
      now - this.lastAlertAt < this.cooldownMs
    ) {
      return false;
    }
    this.lastAlertAt = now;
    return true;
  }

  reset(): void {
    this.lastAlertAt = undefined;
  }
}
