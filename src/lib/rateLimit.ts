export const DESCRIBE_COOLDOWN_MS = 15_000;
export const DESCRIBE_WINDOW_MS = 60 * 60 * 1000;
export const DESCRIBE_MAX_PER_HOUR = 20;

const RATE_LIMIT_STORAGE_KEY = 'visionassist_describe_timestamps';

export interface RateLimitStatus {
  allowed: boolean;
  waitSeconds: number;
  reason: 'cooldown' | 'hourly' | null;
  remainingHourly: number;
}

export function pruneOldTimestamps(
  timestamps: number[],
  now = Date.now(),
): number[] {
  return timestamps.filter((ts) => Number.isFinite(ts) && ts <= now && now - ts < DESCRIBE_WINDOW_MS);
}

export function checkDescribeRateLimit(
  timestamps: number[],
  now = Date.now(),
): RateLimitStatus {
  const active = pruneOldTimestamps(timestamps, now).sort((a, b) => a - b);

  if (active.length > 0) {
    const latest = active[active.length - 1];
    const elapsed = now - latest;
    if (elapsed < DESCRIBE_COOLDOWN_MS) {
      return {
        allowed: false,
        waitSeconds: Math.ceil((DESCRIBE_COOLDOWN_MS - elapsed) / 1000),
        reason: 'cooldown',
        remainingHourly: Math.max(0, DESCRIBE_MAX_PER_HOUR - active.length),
      };
    }
  }

  if (active.length >= DESCRIBE_MAX_PER_HOUR) {
    const oldest = active[0];
    const waitMs = Math.max(1000, DESCRIBE_WINDOW_MS - (now - oldest));
    return {
      allowed: false,
      waitSeconds: Math.ceil(waitMs / 1000),
      reason: 'hourly',
      remainingHourly: 0,
    };
  }

  return {
    allowed: true,
    waitSeconds: 0,
    reason: null,
    remainingHourly: DESCRIBE_MAX_PER_HOUR - active.length,
  };
}

export function loadDescribeTimestamps(): number[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return [];
    }
    const raw = window.localStorage.getItem(RATE_LIMIT_STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((v): v is number => typeof v === 'number')
      : [];
  } catch {
    return [];
  }
}

export function saveDescribeTimestamps(timestamps: number[]): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return;
    }
    window.localStorage.setItem(
      RATE_LIMIT_STORAGE_KEY,
      JSON.stringify(timestamps),
    );
  } catch {
    // Ignore storage errors in private browsing.
  }
}

export function recordDescribeRequest(now = Date.now()): RateLimitStatus {
  const active = pruneOldTimestamps(loadDescribeTimestamps(), now);
  active.push(now);
  saveDescribeTimestamps(active);
  return {
    allowed: true,
    waitSeconds: 0,
    reason: null,
    remainingHourly: Math.max(0, DESCRIBE_MAX_PER_HOUR - active.length),
  };
}
