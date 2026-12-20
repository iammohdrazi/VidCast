import type { Segment, StageItem, TransitionDef } from '../../types';

export interface SegmentTimeSlice {
  segment: Segment;
  index: number;
  startTime: number;
  endTime: number;
}

export interface ActiveTimelineState {
  slice: SegmentTimeSlice;
  localTime: number;
  inTransition: boolean;
  transitionType: TransitionDef['effect'] | null;
  transitionProgress: number; // 0..1 during outgoing transition
  nextSlice: SegmentTimeSlice | null;
}

export function buildSegmentSlices(segments: Segment[]): SegmentTimeSlice[] {
  const slices: SegmentTimeSlice[] = [];
  let cursor = 0;
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i]!;
    const dur = Math.max(0.1, seg.duration);
    slices.push({
      segment: seg,
      index: i,
      startTime: cursor,
      endTime: cursor + dur
    });
    cursor += dur;
  }
  return slices;
}

export function getTotalProjectDuration(segments: Segment[]): number {
  return segments.reduce((sum, s) => sum + Math.max(0.1, s.duration), 0);
}

/**
 * Resolve which segment, local timestamp, and outgoing transition state are active
 * at global timeline time `globalTime`.
 */
export function resolveTimelineAtTime(
  segments: Segment[],
  globalTime: number
): ActiveTimelineState | null {
  if (segments.length === 0) return null;
  const slices = buildSegmentSlices(segments);
  const total = slices[slices.length - 1]!.endTime;
  const clamped = Math.max(0, Math.min(total, globalTime));

  let active = slices[slices.length - 1]!;
  for (const s of slices) {
    if (clamped >= s.startTime && clamped < s.endTime) {
      active = s;
      break;
    }
  }

  const localTime = Math.max(0, clamped - active.startTime);
  const nextSlice = slices[active.index + 1] ?? null;
  const transDur = Math.min(
    Math.max(0, active.segment.transitionOut.duration),
    active.segment.duration * 0.5
  );
  const timeRemaining = active.segment.duration - localTime;
  const inTransition = Boolean(nextSlice && transDur > 0 && timeRemaining <= transDur);
  const transitionProgress = inTransition
    ? Math.max(0, Math.min(1, 1 - timeRemaining / transDur))
    : 0;

  return {
    slice: active,
    localTime,
    inTransition,
    transitionType: inTransition ? active.segment.transitionOut.type : null,
    transitionProgress,
    nextSlice: inTransition ? nextSlice : null
  };
}

export function isItemActiveAtTime(item: StageItem, localTime: number): boolean {
  return localTime >= item.startTime && localTime <= item.startTime + item.duration;
}

export function snapToGrid(time: number, gridSize = 0.25): number {
  if (gridSize <= 0) return time;
  return Math.round(time / gridSize) * gridSize;
}

export function formatTimecode(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe - Math.floor(safe)) * 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}
