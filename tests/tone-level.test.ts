import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TONE_LEVEL,
  MAX_TONE_GAIN,
  MIN_TONE_GAIN,
  gainToToneLevel,
  toneLevelToGain,
} from '../src/core/tone-level';

describe('tone level', () => {
  it('never exceeds the maximum gain, however far the slider is pushed', () => {
    expect(toneLevelToGain(1).gain).toBeCloseTo(MAX_TONE_GAIN, 12);
    expect(toneLevelToGain(4).gain).toBeCloseTo(MAX_TONE_GAIN, 12);
  });

  it('goes to the minimum at zero and says it is muted', () => {
    const result = toneLevelToGain(0);
    expect(result.gain).toBeCloseTo(MIN_TONE_GAIN, 12);
    expect(result.muted).toBe(true);
  });

  it('is not muted anywhere above zero', () => {
    expect(toneLevelToGain(0.01).muted).toBe(false);
  });

  it('lands near the old fixed 0.12 at the default level', () => {
    // Anyone upgrading should not be startled: the default must sound close to what the
    // app used to play.
    const { gain } = toneLevelToGain(DEFAULT_TONE_LEVEL);
    expect(gain).toBeGreaterThan(0.09);
    expect(gain).toBeLessThan(0.16);
  });

  it('rises monotonically', () => {
    const levels = [0, 0.1, 0.3, 0.5, 0.7, 0.9, 1];
    const gains = levels.map((level) => toneLevelToGain(level).gain);
    for (let index = 1; index < gains.length; index += 1) {
      expect(gains[index]!).toBeGreaterThan(gains[index - 1]!);
    }
  });

  it('spends more travel at the quiet end, where hearing is more sensitive', () => {
    // A linear mapping would give equal gain steps for equal slider steps; this curve
    // gives the lower half of the travel less amplitude change than the upper half.
    const lowHalf = toneLevelToGain(0.5).gain - toneLevelToGain(0).gain;
    const highHalf = toneLevelToGain(1).gain - toneLevelToGain(0.5).gain;
    expect(lowHalf).toBeLessThan(highHalf);
  });

  it('clamps a negative level instead of producing a negative gain', () => {
    expect(toneLevelToGain(-3).gain).toBeCloseTo(MIN_TONE_GAIN, 12);
  });

  it('refuses a level that is not a number', () => {
    expect(() => toneLevelToGain(Number.NaN)).toThrow(RangeError);
  });

  it('round-trips a gain back to a slider position', () => {
    for (const level of [0, 0.2, 0.45, 0.8, 1]) {
      const { gain } = toneLevelToGain(level);
      expect(gainToToneLevel(gain)).toBeCloseTo(level, 9);
    }
  });

  it('clamps a stored gain outside the allowed range', () => {
    expect(gainToToneLevel(10)).toBeCloseTo(1, 12);
    expect(gainToToneLevel(-10)).toBeCloseTo(0, 12);
  });
});
