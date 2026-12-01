import { describe, expect, it } from 'vitest';
import { centsBetween } from '../src/core/cents';
import { ratioToFrequency } from '../src/core/ratios';
import { cMajorFiveLimit } from '../src/data/profiles';
import { detectPitchYin } from '../src/audio/yin';

function sine(frequencyHz: number, sampleRate = 48_000, length = 8192): Float32Array {
  const result = new Float32Array(length);
  for (let i = 0; i < length; i += 1) {
    result[i] = 0.5 * Math.sin((2 * Math.PI * frequencyHz * i) / sampleRate);
  }
  return result;
}

describe('natural tuning math', () => {
  it('derives C4 target from the tonic ratio', () => {
    expect(ratioToFrequency(259.2, { numerator: 1, denominator: 1 })).toBeCloseTo(259.2, 8);
  });

  it('uses the configured natural C-major ratios', () => {
    const frequency = (id: string) => cMajorFiveLimit.notes.find((item) => item.id === id)!.frequencyHz;
    expect(frequency('d4-low')).toBeCloseTo(288, 8);
    expect(frequency('d4-high')).toBeCloseTo(291.6, 8);
    expect(frequency('e4')).toBeCloseTo(324, 8);
    expect(frequency('a4')).toBeCloseTo(432, 8);
  });

  it('reports zero cents for an exact target', () => {
    expect(centsBetween(259.2, 259.2)).toBeCloseTo(0, 8);
  });

  it('reports a positive deviation for a sharp pitch', () => {
    expect(centsBetween(261.6256, 259.2)).toBeGreaterThan(0);
  });
});

describe('YIN pitch detection', () => {
  it('detects a 259.2 Hz sine wave within a small tolerance', () => {
    const estimate = detectPitchYin(sine(259.2), 48_000);
    expect(estimate).not.toBeNull();
    expect(estimate!.frequencyHz).toBeCloseTo(259.2, 0);
  });

  it('ignores a silent frame', () => {
    expect(detectPitchYin(new Float32Array(4096), 48_000)).toBeNull();
  });
});
