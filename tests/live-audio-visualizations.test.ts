import { describe, expect, it } from 'vitest';
import { computeSpectrum } from '../src/audio/spectrum';
import { SpectrogramHistory, spectrumToLogDbColumn } from '../src/ui/live-audio-visualizations';

const SAMPLE_RATE = 48_000;
const FFT_SIZE = 8_192;

function tone(frequencyHz: number, amplitude = 0.5): Float32Array {
  const samples = new Float32Array(FFT_SIZE);
  for (let index = 0; index < samples.length; index += 1) {
    samples[index] = amplitude * Math.sin((2 * Math.PI * frequencyHz * index) / SAMPLE_RATE);
  }
  return samples;
}

function strongestRow(column: Float32Array): number {
  let bestIndex = 0;
  for (let index = 1; index < column.length; index += 1) {
    if (column[index]! > column[bestIndex]!) bestIndex = index;
  }
  return bestIndex;
}

function rowFrequency(row: number, rows: number, minHz = 65, maxHz = 2_000): number {
  return minHz * Math.pow(maxHz / minHz, row / (rows - 1));
}

describe('live spectrogram mapping', () => {
  it('maps a 440 Hz sine to the logarithmic row nearest 440 Hz', () => {
    const spectrum = computeSpectrum(tone(440), SAMPLE_RATE);
    expect(spectrum).not.toBeNull();
    const column = spectrumToLogDbColumn(spectrum!);
    const row = strongestRow(column);
    expect(Math.abs(rowFrequency(row, column.length) - 440) / 440).toBeLessThan(0.04);
  });

  it('keeps the configured row count and finite dBFS values', () => {
    const spectrum = computeSpectrum(tone(660), SAMPLE_RATE);
    const column = spectrumToLogDbColumn(spectrum!, { rows: 96, minFrequencyHz: 80, maxFrequencyHz: 1_500 });
    expect(column).toHaveLength(96);
    expect([...column].every(Number.isFinite)).toBe(true);
  });

  it('rejects invalid display ranges instead of silently making a misleading axis', () => {
    const spectrum = computeSpectrum(tone(440), SAMPLE_RATE);
    expect(() => spectrumToLogDbColumn(spectrum!, { minFrequencyHz: 0 })).toThrow(RangeError);
    expect(() => spectrumToLogDbColumn(spectrum!, { minFrequencyHz: 1_000, maxFrequencyHz: 900 })).toThrow(RangeError);
  });

  it('bounds memory and preserves chronological order when the ring wraps', () => {
    const history = new SpectrogramHistory(2, { rows: 128 });
    const frames = [440, 660, 880].map((frequency) => computeSpectrum(tone(frequency), SAMPLE_RATE)!);
    for (const frame of frames) history.push(frame);

    expect(history.size).toBe(2);
    const columns = history.snapshot();
    expect(columns).toHaveLength(2);
    const firstHz = rowFrequency(strongestRow(columns[0]!), history.rows);
    const secondHz = rowFrequency(strongestRow(columns[1]!), history.rows);
    expect(Math.abs(firstHz - 660) / 660).toBeLessThan(0.05);
    expect(Math.abs(secondHz - 880) / 880).toBeLessThan(0.05);
  });

  it('clears the waterfall without retaining stale frames', () => {
    const history = new SpectrogramHistory();
    history.push(computeSpectrum(tone(440), SAMPLE_RATE)!);
    history.clear();
    expect(history.size).toBe(0);
    expect(history.snapshot()).toHaveLength(0);
  });
});
