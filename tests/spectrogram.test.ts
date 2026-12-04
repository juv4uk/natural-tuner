import { describe, expect, it } from 'vitest';
import { computeSpectrum } from '../src/audio/spectrum';
import {
  logFrequencyRowIndex,
  SpectrogramHistory,
  spectrumToLogColumn,
} from '../src/prototypes/spectrogram';

const SAMPLE_RATE = 48_000;

function sine(frequencyHz: number, amplitude = 0.8, size = 8192): Float32Array {
  const samples = new Float32Array(size);
  for (let index = 0; index < size; index += 1) {
    samples[index] = amplitude * Math.sin((2 * Math.PI * frequencyHz * index) / SAMPLE_RATE);
  }
  return samples;
}

describe('log-frequency spectrogram columns', () => {
  it('places a stable sine at its logarithmic frequency row', () => {
    const spectrum = computeSpectrum(sine(440), SAMPLE_RATE);
    expect(spectrum).not.toBeNull();
    const options = { minFrequencyHz: 100, maxFrequencyHz: 4000, height: 192 };
    const column = spectrumToLogColumn(spectrum!, SAMPLE_RATE, options);
    const peakRow = column.indexOf(Math.max(...column));
    const expectedRow = logFrequencyRowIndex(440, options);
    expect(Math.abs(peakRow - expectedRow)).toBeLessThanOrEqual(2);
  });

  it('keeps octave spacing equal on the logarithmic axis', () => {
    const options = { minFrequencyHz: 55, maxFrequencyHz: 7040, height: 256 };
    const base = logFrequencyRowIndex(220, options);
    const octave = logFrequencyRowIndex(440, options);
    const nextOctave = logFrequencyRowIndex(880, options);
    expect(Math.abs((base - octave) - (octave - nextOctave))).toBeLessThan(1e-9);
  });

  it('maps silence to a black column without NaN values', () => {
    const spectrum = computeSpectrum(new Float32Array(8192), SAMPLE_RATE);
    expect(spectrum).not.toBeNull();
    const column = spectrumToLogColumn(spectrum!, SAMPLE_RATE);
    expect(column.length).toBe(256);
    expect(Array.from(column).every((value) => value === 0)).toBe(true);
  });

  it('rejects frequencies above Nyquist and invalid dB ranges', () => {
    const spectrum = computeSpectrum(sine(440), SAMPLE_RATE)!;
    expect(() => spectrumToLogColumn(spectrum, SAMPLE_RATE, {
      minFrequencyHz: 100, maxFrequencyHz: 24_001,
    })).toThrow(RangeError);
    expect(() => spectrumToLogColumn(spectrum, SAMPLE_RATE, {
      floorDb: -12, ceilingDb: -90,
    })).toThrow(RangeError);
  });
});

describe('bounded spectrogram history', () => {
  it('keeps the newest columns in chronological left-to-right order after wrapping', () => {
    const history = new SpectrogramHistory(3, 2);
    history.push([1, 10]);
    history.push([2, 20]);
    history.push([3, 30]);
    history.push([4, 40]);
    expect(history.length).toBe(3);
    expect(Array.from(history.snapshot())).toEqual([2, 3, 4, 20, 30, 40]);
  });

  it('left-pads a partially filled history and clears deterministically', () => {
    const history = new SpectrogramHistory(4, 2);
    history.push([9, 90]);
    history.push([8, 80]);
    expect(Array.from(history.snapshot())).toEqual([0, 0, 9, 8, 0, 0, 90, 80]);
    history.clear();
    expect(history.length).toBe(0);
    expect(Array.from(history.snapshot())).toEqual(new Array(8).fill(0));
  });

  it('rejects mismatched column and snapshot dimensions', () => {
    const history = new SpectrogramHistory(2, 3);
    expect(() => history.push([1, 2])).toThrow(RangeError);
    expect(() => history.snapshot(new Uint8Array(5))).toThrow(RangeError);
  });
});
