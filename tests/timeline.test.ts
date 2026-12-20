import { describe, expect, it } from 'vitest';
import {
  buildSegmentSlices,
  formatTimecode,
  getTotalProjectDuration,
  resolveTimelineAtTime,
  snapToGrid
} from '../src/renderer/engine/timeline/sequencer';
import type { Segment } from '../src/renderer/types';

const segments: Segment[] = [
  {
    id: 's1',
    name: 'One',
    duration: 4,
    backgroundId: 'park',
    syncWalkToBackground: true,
    manualScrollSpeed: null,
    transitionOut: { type: 'cross_dissolve', duration: 1 },
    items: [],
    audio: []
  },
  {
    id: 's2',
    name: 'Two',
    duration: 6,
    backgroundId: 'office',
    syncWalkToBackground: false,
    manualScrollSpeed: null,
    transitionOut: { type: 'fade', duration: 0.5 },
    items: [],
    audio: []
  }
];

describe('timeline sequencer', () => {
  it('computes total duration and contiguous slices', () => {
    expect(getTotalProjectDuration(segments)).toBe(10);
    const slices = buildSegmentSlices(segments);
    expect(slices[0]?.startTime).toBe(0);
    expect(slices[0]?.endTime).toBe(4);
    expect(slices[1]?.startTime).toBe(4);
    expect(slices[1]?.endTime).toBe(10);
  });

  it('detects outgoing transition windows cleanly', () => {
    const mid = resolveTimelineAtTime(segments, 3.5);
    expect(mid?.slice.segment.id).toBe('s1');
    expect(mid?.inTransition).toBe(true);
    expect(mid?.transitionType).toBe('cross_dissolve');
    expect(mid?.transitionProgress).toBeCloseTo(0.5, 4);
  });

  it('resolves second segment past boundary', () => {
    const state = resolveTimelineAtTime(segments, 5.2);
    expect(state?.slice.segment.id).toBe('s2');
    expect(state?.localTime).toBeCloseTo(1.2, 4);
    expect(state?.inTransition).toBe(false);
  });

  it('snaps to grid and formats timecode', () => {
    expect(snapToGrid(1.13, 0.25)).toBeCloseTo(1.25, 5);
    expect(formatTimecode(65.4)).toBe('01:05.4');
  });
});
