import { describe, expect, it } from 'vitest';
import { mergeSpectrumMaximum, type Spectrum } from '../src/audio/spectrum';

function spectrum(values: number[], binHz = 5, fftSize = 16): Spectrum {
  return { binHz, fftSize, magnitudes: Float64Array.from(values) };
}

describe('spectrum peak-hold aggregation', () => {
  it('keeps the maximum magnitude in each bin across a visual column window', () => {
    const first = spectrum([0, 0.1, 0.8, 0.2, 0.05]);
    const second = spectrum([0, 0.5, 0.2, 0.9, 0.01]);
    const third = spectrum([0, 0.2, 0.4, 0.3, 0.7]);

    const pending = mergeSpectrumMaximum(null, first)!;
    expect(pending).not.toBe(first);
    expect(pending.magnitudes).not.toBe(first.magnitudes);

    expect(mergeSpectrumMaximum(pending, second)).toBe(pending);
    expect(mergeSpectrumMaximum(pending, third)).toBe(pending);
    expect(Array.from(pending.magnitudes)).toEqual([0, 0.5, 0.8, 0.9, 0.7]);

    // Source FFT frames remain unchanged; the accumulator owns its copy.
    expect(Array.from(first.magnitudes)).toEqual([0, 0.1, 0.8, 0.2, 0.05]);
    expect(Array.from(second.magnitudes)).toEqual([0, 0.5, 0.2, 0.9, 0.01]);
  });

  it('retains an earlier transient through a following quiet frame', () => {
    const attack = spectrum([0, 0.01, 0.95, 0.02]);
    const quiet = spectrum([0, 0.01, 0.03, 0.02]);
    const pending = mergeSpectrumMaximum(null, attack);
    expect(mergeSpectrumMaximum(pending, quiet)?.magnitudes[2]).toBeCloseTo(0.95, 8);
  });

  it('keeps the bucket empty when every frame has no spectrum', () => {
    expect(mergeSpectrumMaximum(null, null)).toBeNull();
  });

  it('starts a fresh bucket when sample-rate/FFT geometry changes', () => {
    const first = spectrum([0, 0.1, 0.8], 5, 16);
    const changed = spectrum([0, 0.2, 0.3], 6, 16);
    const pending = mergeSpectrumMaximum(null, first)!;
    const next = mergeSpectrumMaximum(pending, changed)!;
    expect(next).not.toBe(pending);
    expect(next.binHz).toBe(6);
    expect(Array.from(next.magnitudes)).toEqual([0, 0.2, 0.3]);
  });

  it('keeps a null input from erasing a transient already collected in the bucket', () => {
    const attack = spectrum([0, 0.04, 0.8]);
    const pending = mergeSpectrumMaximum(null, attack);
    expect(mergeSpectrumMaximum(pending, null)).toBe(pending);
    expect(pending?.magnitudes[2]).toBeCloseTo(0.8, 8);
  });
});
