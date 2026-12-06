import type { SpatialDetection } from './spatial';

export interface VideoDetectionEntry {
  id: number;
  timestampSec: number;
  timestampLabel: string;
  items: Array<{
    label: string;
    position: string;
    distance: string;
    score: number;
  }>;
}

export interface VideoSummaryItem {
  label: string;
  count: number;
}

export function formatVideoTimestamp(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) {
    return '00:00';
  }
  const totalSec = Math.floor(seconds);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function buildVideoSummary(
  counts: Record<string, number>,
): VideoSummaryItem[] {
  return Object.entries(counts)
    .filter(([, count]) => count > 0)
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

export function createVideoDetectionEntry(
  id: number,
  timestampSec: number,
  detections: SpatialDetection[],
): VideoDetectionEntry {
  return {
    id,
    timestampSec,
    timestampLabel: formatVideoTimestamp(timestampSec),
    items: detections.map((det) => ({
      label: det.label,
      position: det.position,
      distance: det.distance,
      score: Math.round(det.score * 100),
    })),
  };
}

export function formatVideoResultsForCopy(
  fileName: string,
  summary: VideoSummaryItem[],
  entries: VideoDetectionEntry[],
): string {
  const header = `VisionAssist Lite — Video Detections (${fileName || 'Local video'})`;
  const summaryLine =
    summary.length > 0
      ? `Summary: ${summary.map((s) => `${s.label} (${s.count})`).join(', ')}`
      : 'Summary: No objects detected yet.';

  const lines = entries.map((entry) => {
    const desc = entry.items
      .map((item) => `${item.label} [${item.position}, ${item.distance}, ${item.score}%]`)
      .join('; ');
    return `[${entry.timestampLabel}] ${desc}`;
  });

  return [header, summaryLine, '', ...lines].join('\n').trim();
}
