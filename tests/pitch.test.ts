import { describe, expect, it } from 'vitest';
import { correctOctaveError, midiToFrequency, midiToLabel, nearestEqualTemperedPitch } from '../src/core/notes';
import { detectPitchYin } from '../src/audio/yin';

function sine(frequencyHz: number, sampleRate = 48_000, length = 8192): Float32Array {
  const result = new Float32Array(length);
  for (let i = 0; i < length; i += 1) {
    result[i] = 0.5 * Math.sin((2 * Math.PI * frequencyHz * i) / sampleRate);
  }
  return result;
}

describe('note naming', () => {
  it('round-trips midi numbers and labels', () => {
    expect(midiToLabel(69)).toBe('A4');
    expect(midiToLabel(60)).toBe('C4');
    expect(midiToLabel(21)).toBe('A0');
    expect(midiToFrequency(69, 432)).toBeCloseTo(432, 8);
  });

  it('finds the nearest equal-tempered pitch', () => {
    const exact = nearestEqualTemperedPitch(432, 432);
    expect(exact.label).toBe('A4');
    expect(exact.cents).toBeCloseTo(0, 8);

    const sharp = nearestEqualTemperedPitch(432 * Math.pow(2, 25 / 1200), 432);
    expect(sharp.label).toBe('A4');
    expect(sharp.cents).toBeCloseTo(25, 6);
  });

  it('describes just-intonation degrees against equal temperament', () => {
    const c4 = nearestEqualTemperedPitch(259.2, 432);
    expect(c4.label).toBe('C4');
    expect(c4.cents).toBeCloseTo(15.641, 2);
  });
});

describe('octave error correction', () => {
  it('folds a doubled reading back onto the reference octave', () => {
    expect(correctOctaveError(518.4, 259.2)).toBeCloseTo(259.2, 8);
    expect(correctOctaveError(129.6, 259.2)).toBeCloseTo(259.2, 8);
  });

  it('leaves a genuinely different pitch alone', () => {
    expect(correctOctaveError(400, 259.2)).toBeCloseTo(400, 8);
  });

  it('ignores invalid input', () => {
    expect(correctOctaveError(0, 259.2)).toBe(0);
    expect(correctOctaveError(259.2, 0)).toBe(259.2);
  });
});

describe('YIN pitch detection', () => {
  it('detects a 259.2 Hz sine wave within a small tolerance', () => {
    const estimate = detectPitchYin(sine(259.2), 48_000);
    expect(estimate).not.toBeNull();
    expect(estimate!.frequencyHz).toBeCloseTo(259.2, 0);
  });

  it('detects a higher note with a short period', () => {
    const estimate = detectPitchYin(sine(880), 48_000);
    expect(estimate).not.toBeNull();
    expect(estimate!.frequencyHz).toBeCloseTo(880, 0);
  });

  it('ignores a silent frame', () => {
    expect(detectPitchYin(new Float32Array(4096), 48_000)).toBeNull();
  });
});
