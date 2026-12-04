import { describe, expect, it } from 'vitest';
import {
  appendSpectrogramColumn,
  clearSpectrogramHistory,
  createSpectrogramHistory,
  frequencyToSpectrogramRow,
  projectSpectrumColumn,
  snapshotSpectrogram,
} from '../src/audio/spectrogram';

const CONFIG = {
  rows: 96,
  minFrequencyHz: 50,
  maxFrequencyHz: 8_000,
  minDecibels: -100,
  maxDecibels: -20,
};

describe('Log-frequency spectrogram projection', () => {
  it('maps equal octave steps to equal row distances', () => {
    const row220 = frequencyToSpectrogramRow(220, CONFIG)!;
    const row440 = frequencyToSpectrogramRow(440, CONFIG)!;
    const row880 = frequencyToSpectrogramRow(880, CONFIG)!;
    expect(Math.abs((row220 - row440) - (row440 - row880))).toBeLessThanOrEqual(1);
  });

  it('uses high frequencies at the top and low frequencies at the bottom', () => {
    expect(frequencyToSpectrogramRow(8_000, CONFIG)).toBe(0);
    expect(frequencyToSpectrogramRow(50, CONFIG)).toBe(95);
    expect(frequencyToSpectrogramRow(20, CONFIG)).toBeNull();
  });

  it('projects the strongest bin in each logarithmic band to 0..255', () => {
    const fftSize = 8192;
    const sampleRate = 48_000;
    const values = new Float32Array(fftSize / 2).fill(-100);
    values[Math.round(440 / (sampleRate / fftSize))] = -20;
    values[Math.round(880 / (sampleRate / fftSize))] = -60;

    const column = projectSpectrumColumn(values, sampleRate, fftSize, CONFIG);
    expect(column).toHaveLength(CONFIG.rows);
    expect(column[frequencyToSpectrogramRow(440, CONFIG)!]).toBe(255);
    expect(column[frequencyToSpectrogramRow(880, CONFIG)!]).toBeGreaterThanOrEqual(127);
    expect(column[frequencyToSpectrogramRow(880, CONFIG)!]).toBeLessThanOrEqual(128);
    expect(column[frequencyToSpectrogramRow(1_760, CONFIG)!]).toBe(0);
  });

  it('clamps non-finite analyser bins to the configured floor', () => {
    const values = new Float32Array(4096).fill(-100);
    values[80] = Number.NaN;
    values[81] = Number.NEGATIVE_INFINITY;
    const column = projectSpectrumColumn(values, 48_000, 8192, CONFIG);
    expect(column.every((value) => value === 0)).toBe(true);
  });

  it('rejects invalid FFT frames and Nyquist ranges', () => {
    const values = new Float32Array(4096);
    expect(() => projectSpectrumColumn(values, 48_000, 8192, {
      ...CONFIG,
      maxFrequencyHz: 30_000,
    })).toThrow(RangeError);
    expect(() => projectSpectrumColumn(values, 48_000, 4096, CONFIG)).toThrow(RangeError);
    expect(() => projectSpectrumColumn(values, 0, 8192, CONFIG)).toThrow(RangeError);
  });

  it('rejects invalid projection bounds', () => {
    expect(() => frequencyToSpectrogramRow(440, { ...CONFIG, rows: 4 })).toThrow(RangeError);
    expect(() => frequencyToSpectrogramRow(440, { ...CONFIG, minFrequencyHz: 0 })).toThrow(RangeError);
    expect(() => frequencyToSpectrogramRow(440, { ...CONFIG, maxDecibels: -120 })).toThrow(RangeError);
  });
});

describe('Bounded spectrogram history', () => {
  it('pads the left side until enough time columns arrive', () => {
    const history = createSpectrogramHistory(4, 8);
    appendSpectrogramColumn(history, new Uint8Array(8).fill(10), 10);
    appendSpectrogramColumn(history, new Uint8Array(8).fill(20), 20);
    const snapshot = snapshotSpectrogram(history);
    expect(snapshot.count).toBe(2);
    expect(snapshot.timestampsMs).toEqual([10, 20]);
    expect([...snapshot.pixels.slice(0, 4)]).toEqual([0, 0, 10, 20]);
  });

  it('keeps the newest columns in chronological order after ring wrap', () => {
    const history = createSpectrogramHistory(3, 8);
    appendSpectrogramColumn(history, new Uint8Array(8).fill(1), 10);
    appendSpectrogramColumn(history, new Uint8Array(8).fill(2), 20);
    appendSpectrogramColumn(history, new Uint8Array(8).fill(3), 30);
    appendSpectrogramColumn(history, new Uint8Array(8).fill(4), 40);
    const snapshot = snapshotSpectrogram(history);
    expect(snapshot.count).toBe(3);
    expect(snapshot.timestampsMs).toEqual([20, 30, 40]);
    expect([...snapshot.pixels.slice(0, 3)]).toEqual([2, 3, 4]);
  });

  it('rejects wrong column heights and non-monotonic timestamps', () => {
    const history = createSpectrogramHistory(3, 8);
    const column = new Uint8Array(8);
    appendSpectrogramColumn(history, column, 100);
    expect(() => appendSpectrogramColumn(history, new Uint8Array(7), 110)).toThrow(RangeError);
    expect(() => appendSpectrogramColumn(history, column, 100)).toThrow(RangeError);
  });

  it('clears timestamps and pixels without changing the ring dimensions', () => {
    const history = createSpectrogramHistory(3, 8);
    appendSpectrogramColumn(history, new Uint8Array(8).fill(200), 100);
    clearSpectrogramHistory(history);
    const snapshot = snapshotSpectrogram(history);
    expect(snapshot.count).toBe(0);
    expect(snapshot.timestampsMs).toEqual([]);
    expect(snapshot.pixels.every((value) => value === 0)).toBe(true);
    expect(history.nextColumn).toBe(0);
  });

  it('uses a bounded allocation for every history size', () => {
    const history = createSpectrogramHistory(240, 112);
    expect(history.values).toHaveLength(26_880);
    expect(history.timestampsMs).toHaveLength(240);
  });
});
