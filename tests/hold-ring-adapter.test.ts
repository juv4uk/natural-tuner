import { describe, expect, it } from 'vitest';
import { adaptPitchFrameToHoldRingSample } from '../src/core/hold-ring-adapter';

const A4 = 440;

describe('adaptPitchFrameToHoldRingSample', () => {
  it('preserves the existing timestamp and estimator confidence', () => {
    expect(adaptPitchFrameToHoldRingSample({
      timeMs: 1250,
      measuredFrequencyHz: A4,
      targetFrequencyHz: A4,
      periodicity: 0.82,
    })).toEqual({
      tMs: 1250,
      centsOffTarget: 0,
      confidence: 0.82,
    });
  });

  it('maps measured sharp and flat offsets to signed cents', () => {
    const sharp = adaptPitchFrameToHoldRingSample({
      timeMs: 100,
      measuredFrequencyHz: A4 * 2 ** (5 / 1200),
      targetFrequencyHz: A4,
      periodicity: 0.9,
    });
    const flat = adaptPitchFrameToHoldRingSample({
      timeMs: 120,
      measuredFrequencyHz: A4 * 2 ** (-5 / 1200),
      targetFrequencyHz: A4,
      periodicity: 0.9,
    });

    expect(sharp?.centsOffTarget).toBeCloseTo(5, 8);
    expect(flat?.centsOffTarget).toBeCloseTo(-5, 8);
  });

  it('accepts a frame exactly at the existing YIN periodicity threshold', () => {
    const sample = adaptPitchFrameToHoldRingSample({
      timeMs: 200,
      measuredFrequencyHz: A4,
      targetFrequencyHz: A4,
      periodicity: 0.55,
    });

    expect(sample).not.toBeNull();
    expect(sample?.confidence).toBe(0.55);
  });

  it('omits no-signal, missing-target, and low-confidence frames', () => {
    const base = {
      timeMs: 200,
      measuredFrequencyHz: A4,
      targetFrequencyHz: A4,
      periodicity: 0.8,
    };

    expect(adaptPitchFrameToHoldRingSample({ ...base, measuredFrequencyHz: null })).toBeNull();
    expect(adaptPitchFrameToHoldRingSample({ ...base, targetFrequencyHz: null })).toBeNull();
    expect(adaptPitchFrameToHoldRingSample({ ...base, periodicity: null })).toBeNull();
    expect(adaptPitchFrameToHoldRingSample({ ...base, periodicity: 0.54 })).toBeNull();
  });

  it('omits invalid frequency, timestamp, or periodicity values', () => {
    const base = {
      timeMs: 200,
      measuredFrequencyHz: A4,
      targetFrequencyHz: A4,
      periodicity: 0.8,
    };

    expect(adaptPitchFrameToHoldRingSample({ ...base, timeMs: Number.NaN })).toBeNull();
    expect(adaptPitchFrameToHoldRingSample({ ...base, timeMs: -1 })).toBeNull();
    expect(adaptPitchFrameToHoldRingSample({ ...base, measuredFrequencyHz: 0 })).toBeNull();
    expect(adaptPitchFrameToHoldRingSample({ ...base, measuredFrequencyHz: Number.POSITIVE_INFINITY })).toBeNull();
    expect(adaptPitchFrameToHoldRingSample({ ...base, targetFrequencyHz: -1 })).toBeNull();
    expect(adaptPitchFrameToHoldRingSample({ ...base, periodicity: Number.NaN })).toBeNull();
    expect(adaptPitchFrameToHoldRingSample({ ...base, periodicity: 1.01 })).toBeNull();
  });

  it('allows an explicit confidence threshold and validates its range', () => {
    const frame = {
      timeMs: 200,
      measuredFrequencyHz: A4,
      targetFrequencyHz: A4,
      periodicity: 0.6,
    };

    expect(adaptPitchFrameToHoldRingSample(frame, { minimumPeriodicity: 0.7 })).toBeNull();
    expect(adaptPitchFrameToHoldRingSample(frame, { minimumPeriodicity: 0.5 })).not.toBeNull();
    expect(() => adaptPitchFrameToHoldRingSample(frame, { minimumPeriodicity: -0.1 })).toThrow(RangeError);
    expect(() => adaptPitchFrameToHoldRingSample(frame, { minimumPeriodicity: 1.1 })).toThrow(RangeError);
  });
});
