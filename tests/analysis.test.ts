import { describe, expect, it } from 'vitest';
import { computeSpectrum, findHarmonics } from '../src/audio/spectrum';
import { detectPitchMpm } from '../src/audio/mpm';

const SAMPLE_RATE = 48_000;

function sine(frequencyHz: number, length = 8192): Float32Array {
  const samples = new Float32Array(length);
  for (let i = 0; i < length; i += 1) {
    samples[i] = 0.5 * Math.sin((2 * Math.PI * frequencyHz * i) / SAMPLE_RATE);
  }
  return samples;
}

/** Additive tone with the given partial amplitudes, starting at the fundamental. */
function harmonicTone(fundamentalHz: number, amplitudes: number[], length = 8192): Float32Array {
  const samples = new Float32Array(length);
  amplitudes.forEach((amplitude, index) => {
    const partialHz = fundamentalHz * (index + 1);
    for (let i = 0; i < length; i += 1) {
      samples[i]! += amplitude * Math.sin((2 * Math.PI * partialHz * i) / SAMPLE_RATE);
    }
  });
  return samples;
}

describe('magnitude spectrum', () => {
  it('places a pure sine in the expected bin', () => {
    const spectrum = computeSpectrum(sine(259.2), SAMPLE_RATE);
    expect(spectrum).not.toBeNull();
    let peakBin = 0;
    for (let bin = 1; bin < spectrum!.magnitudes.length; bin += 1) {
      if (spectrum!.magnitudes[bin]! > spectrum!.magnitudes[peakBin]!) peakBin = bin;
    }
    const peakHz = peakBin * spectrum!.binHz;
    expect(Math.abs(peakHz - 259.2)).toBeLessThan(spectrum!.binHz);
  });

  it('rejects frames that are too short or invalid', () => {
    expect(computeSpectrum(new Float32Array(256), SAMPLE_RATE)).toBeNull();
    expect(computeSpectrum(sine(440), 0)).toBeNull();
  });

  it('uses the most recent samples of a longer buffer', () => {
    const samples = new Float32Array(20_000);
    samples.set(sine(440, 12_000), 8_000);
    const spectrum = computeSpectrum(samples, SAMPLE_RATE, { maxSize: 8192 })!;
    let peakBin = 0;
    for (let bin = 1; bin < spectrum.magnitudes.length; bin += 1) {
      if (spectrum.magnitudes[bin]! > spectrum.magnitudes[peakBin]!) peakBin = bin;
    }
    expect(Math.abs(peakBin * spectrum.binHz - 440)).toBeLessThan(spectrum.binHz);
  });
});

describe('harmonic analysis', () => {
  it('finds every partial of a rich tone within a few cents', () => {
    const fundamentalHz = 259.2;
    const amplitudes = [0.5, 0.32, 0.22, 0.14, 0.1, 0.07];
    const spectrum = computeSpectrum(harmonicTone(fundamentalHz, amplitudes), SAMPLE_RATE)!;
    const peaks = findHarmonics(spectrum, fundamentalHz, 6);

    expect(peaks).toHaveLength(6);
    peaks.forEach((peak, index) => {
      expect(peak.partial).toBe(index + 1);
      expect(peak.expectedHz).toBeCloseTo(fundamentalHz * (index + 1), 6);
      expect(Math.abs(peak.cents)).toBeLessThan(3);
    });
  });

  it('reports level relative to the strongest partial', () => {
    const spectrum = computeSpectrum(harmonicTone(200, [0.2, 0.5, 0.1]), SAMPLE_RATE)!;
    const peaks = findHarmonics(spectrum, 200, 3);
    expect(peaks[0]!.relativeDb).toBeLessThan(-5);
    expect(peaks[1]!.relativeDb).toBeCloseTo(0, 1);
    expect(peaks[2]!.relativeDb).toBeLessThan(-10);
  });

  it('does not invent partials past the Nyquist limit', () => {
    const spectrum = computeSpectrum(sine(4000), SAMPLE_RATE)!;
    const peaks = findHarmonics(spectrum, 4000, 8);
    expect(peaks.length).toBeLessThanOrEqual(6);
    expect(peaks.every((peak) => peak.expectedHz < SAMPLE_RATE / 2)).toBe(true);
  });

  it('returns nothing for an invalid fundamental', () => {
    const spectrum = computeSpectrum(sine(440), SAMPLE_RATE)!;
    expect(findHarmonics(spectrum, 0)).toEqual([]);
    expect(findHarmonics(spectrum, Number.NaN)).toEqual([]);
  });
});

describe('MPM cross-check', () => {
  it('detects a pure sine with high clarity', () => {
    const estimate = detectPitchMpm(sine(259.2), SAMPLE_RATE);
    expect(estimate).not.toBeNull();
    expect(estimate!.frequencyHz).toBeCloseTo(259.2, 0);
    expect(estimate!.clarity).toBeGreaterThan(0.9);
  });

  it('detects the fundamental of a rich tone', () => {
    const estimate = detectPitchMpm(harmonicTone(259.2, [0.5, 0.3, 0.2, 0.1]), SAMPLE_RATE);
    expect(estimate).not.toBeNull();
    expect(Math.abs(1200 * Math.log2(estimate!.frequencyHz / 259.2))).toBeLessThan(2);
  });

  it('keeps the fundamental when the fundamental itself is weak', () => {
    const estimate = detectPitchMpm(harmonicTone(216, [0.02, 0.5, 0.3, 0.2, 0.1, 0.06]), SAMPLE_RATE);
    expect(estimate).not.toBeNull();
    expect(Math.abs(1200 * Math.log2(estimate!.frequencyHz / 216))).toBeLessThan(2);
  });

  it('refuses silence and invalid input', () => {
    expect(detectPitchMpm(new Float32Array(4096), SAMPLE_RATE)).toBeNull();
    expect(detectPitchMpm(sine(440), 0)).toBeNull();
    expect(detectPitchMpm(new Float32Array(256), SAMPLE_RATE)).toBeNull();
  });
});
