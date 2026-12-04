import { describe, expect, it } from 'vitest';
import type { Spectrum } from '../src/audio/spectrum';
import {
  createSpectrogramBuffer,
  pushSpectrum,
} from '../src/core/spectrogram';

function makeSpectrum(values: number[], binHz = 100): Spectrum {
  return {
    binHz,
    magnitudes: Float64Array.from(values),
    fftSize: values.length * 2,
  };
}

describe('spectrogram visible frequency bounds', () => {
  it('normalizes only against bins inside the displayed frequency range', () => {
    const buffer = createSpectrogramBuffer({
      minHz: 200,
      maxHz: 400,
      width: 2,
      height: 4,
      minDb: -80,
      maxDb: 0,
      logFrequency: false,
    });

    // DC, 100 Hz (below), 200 Hz, 300 Hz, 400 Hz, 500 Hz (above).
    // The two out-of-range tones are deliberately much stronger than all visible bins.
    pushSpectrum(buffer, makeSpectrum([100, 20, 0.5, 0.25, 0.125, 100]));

    const column = (buffer.cursor - 1 + buffer.width) % buffer.width;
    const values = Array.from(
      { length: buffer.height },
      (_, row) => buffer.data[column * buffer.height + row]!,
    );

    expect(values[0]).toBeCloseTo(0, 5);
    expect(values[1]).toBe(-80);
    expect(values[2]).toBeCloseTo(20 * Math.log10(0.25 / 0.5), 4);
    expect(values[3]).toBeCloseTo(20 * Math.log10(0.125 / 0.5), 4);
  });

  it('writes a blank column when the spectrum has no bins in the visible range', () => {
    const buffer = createSpectrogramBuffer({
      minHz: 9_000,
      maxHz: 10_000,
      width: 2,
      height: 4,
      minDb: -80,
      maxDb: 0,
    });

    pushSpectrum(buffer, makeSpectrum([0, 1, 0.5, 0.25, 0.1], 1_000));

    expect(buffer.filled).toBe(1);
    expect(buffer.data.every((value) => value === -80)).toBe(true);
  });

  it('writes a blank column for an invalid frequency-bin width', () => {
    const buffer = createSpectrogramBuffer({
      minHz: 100,
      maxHz: 400,
      width: 2,
      height: 4,
      minDb: -80,
      maxDb: 0,
    });

    pushSpectrum(buffer, makeSpectrum([0, 1, 0.5, 0.25], 0));

    expect(buffer.filled).toBe(1);
    expect(buffer.data.every((value) => value === -80)).toBe(true);
  });
});

describe('spectrogram allocation bounds', () => {
  it('rejects a grid that exceeds the fixed cell budget', () => {
    expect(() => createSpectrogramBuffer({
      minHz: 100,
      maxHz: 4_000,
      width: 2_000,
      height: 600,
    })).toThrow(RangeError);
  });

  it('rejects non-finite display levels', () => {
    expect(() => createSpectrogramBuffer({
      minHz: 100,
      maxHz: 4_000,
      minDb: Number.NEGATIVE_INFINITY,
    })).toThrow(RangeError);

    expect(() => createSpectrogramBuffer({
      minHz: 100,
      maxHz: 4_000,
      maxDb: Number.POSITIVE_INFINITY,
    })).toThrow(RangeError);
  });
});
