import type { DetectedObject } from '@tensorflow-models/coco-ssd';

export type HorizontalPosition = 'left' | 'center' | 'right';
export type DistanceBucket = 'near' | 'far';

export interface SpatialDetection {
  label: string;
  score: number;
  bbox: [number, number, number, number];
  position: HorizontalPosition;
  distance: DistanceBucket;
  areaRatio: number;
}

const DEFAULT_MIN_SCORE = 0.5;
const LEFT_THRESHOLD = 0.35;
const RIGHT_THRESHOLD = 0.65;
const NEAR_AREA_THRESHOLD = 0.14;
const NEAR_HEIGHT_THRESHOLD = 0.45;

/** Minimum frame area ratio (> 35%) to trigger a very-close obstacle alert. */
export const OBSTACLE_AREA_THRESHOLD = 0.35;
/** Center third horizontal bounds used to check whether an obstacle is ahead. */
export const OBSTACLE_CENTER_START = 1 / 3;
export const OBSTACLE_CENTER_END = 2 / 3;

/**
 * Classifies a bounding box center X coordinate into left, center, or right.
 * When `mirrored` is true (front camera), flips left and right so announcements
 * match the user's own left and right.
 */
export function getHorizontalPosition(
  centerX: number,
  frameWidth: number,
  mirrored = false,
): HorizontalPosition {
  if (frameWidth <= 0) {
    return 'center';
  }
  const rawNormalized = centerX / frameWidth;
  const normalizedX = mirrored ? 1 - rawNormalized : rawNormalized;
  if (normalizedX < LEFT_THRESHOLD) {
    return 'left';
  }
  if (normalizedX > RIGHT_THRESHOLD) {
    return 'right';
  }
  return 'center';
}

/**
 * Estimates whether a detected object is near or far from its relative bounding box size.
 */
export function getDistanceBucket(
  bboxWidth: number,
  bboxHeight: number,
  frameWidth: number,
  frameHeight: number,
): { distance: DistanceBucket; areaRatio: number } {
  if (frameWidth <= 0 || frameHeight <= 0) {
    return { distance: 'far', areaRatio: 0 };
  }

  const clampedW = Math.max(0, bboxWidth);
  const clampedH = Math.max(0, bboxHeight);
  const areaRatio = (clampedW * clampedH) / (frameWidth * frameHeight);
  const heightRatio = clampedH / frameHeight;

  const distance: DistanceBucket =
    areaRatio >= NEAR_AREA_THRESHOLD || heightRatio >= NEAR_HEIGHT_THRESHOLD
      ? 'near'
      : 'far';

  return { distance, areaRatio };
}

/**
 * Converts raw COCO-SSD detections into spatially annotated detections,
 * ordered with nearer and higher-confidence objects first.
 */
export function analyzeDetections(
  detections: DetectedObject[],
  frameWidth: number,
  frameHeight: number,
  minScore = DEFAULT_MIN_SCORE,
  mirrored = false,
): SpatialDetection[] {
  return detections
    .filter((det) => det.score >= minScore)
    .map((det) => {
      const [x, y, width, height] = det.bbox;
      const centerX = x + width / 2;
      const position = getHorizontalPosition(centerX, frameWidth, mirrored);
      const { distance, areaRatio } = getDistanceBucket(
        width,
        height,
        frameWidth,
        frameHeight,
      );

      return {
        label: det.class,
        score: det.score,
        bbox: [x, y, width, height] as [number, number, number, number],
        position,
        distance,
        areaRatio,
      };
    })
    .sort((a, b) => {
      if (a.distance !== b.distance) {
        return a.distance === 'near' ? -1 : 1;
      }
      if (Math.abs(b.areaRatio - a.areaRatio) > 0.03) {
        return b.areaRatio - a.areaRatio;
      }
      return b.score - a.score;
    });
}

/**
 * Returns true if a detection covers more than OBSTACLE_AREA_THRESHOLD (35%)
 * of the frame and horizontally overlaps the center third of the frame.
 */
export function isObstacleAhead(
  detection: SpatialDetection,
  frameWidth: number,
): boolean {
  if (frameWidth <= 0 || detection.areaRatio <= OBSTACLE_AREA_THRESHOLD) {
    return false;
  }

  const [x, , width] = detection.bbox;
  if (width <= 0) {
    return false;
  }

  const centerStart = frameWidth * OBSTACLE_CENTER_START;
  const centerEnd = frameWidth * OBSTACLE_CENTER_END;
  return x < centerEnd && x + width > centerStart;
}

/**
 * Returns the highest-priority obstacle ahead, or null if none qualify.
 */
export function findObstacleAhead(
  detections: SpatialDetection[],
  frameWidth: number,
): SpatialDetection | null {
  for (const det of detections) {
    if (isObstacleAhead(det, frameWidth)) {
      return det;
    }
  }
  return null;
}
