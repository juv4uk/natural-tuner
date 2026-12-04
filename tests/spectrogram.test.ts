import { describe, expect, it } from 'vitest';
import {
  columnFromMagnitudes,
  levelColour,
  logBandEdges,
  pushColumn,
} from '../src/core/spectrogram';

const SAMPLE_RATE = 48_000;

/** Спектр із піком на заданій частоті. */
function spectrumWithPeak(peakHz: number, bins = 512): Float32Array {
  const magnitudes = new Float32Array(bins);
  const binHz = SAMPLE_RATE / 2 / bins;
  const index = Math.round(peakHz / binHz);
  if (index >= 0 && index < bins) magnitudes[index] = 1;
  return magnitudes;
}

describe('Spectrogram bands', () => {
  it('spaces bands evenly in octaves, not in hertz', () => {
    const edges = logBandEdges(12, 55, 55 * 2 ** 12);
    // Each band is one octave, so the ratio is constant.
    for (const [low, high] of edges) {
      expect(high / low).toBeCloseTo(2, 6);
    }
    expect(edges).toHaveLength(12);
  });

  it('refuses nonsense ranges instead of producing a flat image', () => {
    expect(() => logBandEdges(0, 55, 8000)).toThrow(RangeError);
    expect(() => logBandEdges(96, 0, 8000)).toThrow(RangeError);
    expect(() => logBandEdges(96, 8000, 55)).toThrow(RangeError);
  });
});

describe('Spectrogram column', () => {
  it('puts a peak in the band that contains it, within the FFT resolution', () => {
    // 512 bins at 48 kHz is 46.9 Hz per bin, so 440 Hz lands on the bin at 421.9.
    // The spectrogram can only place a tone as precisely as the transform allows,
    // and the test must respect that instead of pretending otherwise.
    const magnitudes = spectrumWithPeak(440);
    const binHz = SAMPLE_RATE / 2 / magnitudes.length;
    const actualHz = Math.round(440 / binHz) * binHz;

    const levels = columnFromMagnitudes(magnitudes, SAMPLE_RATE);
    const loudest = levels.indexOf(Math.max(...levels));
    const edges = logBandEdges(levels.length, 55, 8000);
    const [low, high] = edges[loudest]!;

    expect(actualHz).toBeGreaterThanOrEqual(low);
    expect(actualHz).toBeLessThanOrEqual(high);
    // One band, not a smear across neighbours.
    expect(levels.filter((level) => level > 0).length).toBe(1);
  });

  it('keeps a quiet harmonic visible, which a linear scale would not', () => {
    // The second harmonic at 1/100 of the amplitude: in decibels it is still there.
    const magnitudes = spectrumWithPeak(440);
    const binHz = SAMPLE_RATE / 2 / magnitudes.length;
    magnitudes[Math.round(880 / binHz)] = 0.01;
    const levels = columnFromMagnitudes(magnitudes, SAMPLE_RATE, { dynamicRangeDb: 60 });
    expect(levels.filter((level) => level > 0).length).toBeGreaterThanOrEqual(2);
  });

  it('renders silence as a flat zero column, not as noise', () => {
    const levels = columnFromMagnitudes(new Float32Array(512), SAMPLE_RATE);
    expect(levels.every((level) => level === 0)).toBe(true);
  });

  it('normalises so the loudest band is one', () => {
    const levels = columnFromMagnitudes(spectrumWithPeak(440), SAMPLE_RATE);
    expect(Math.max(...levels)).toBeCloseTo(1, 6);
  });

  it('rejects a nonsense sample rate', () => {
    expect(() => columnFromMagnitudes(spectrumWithPeak(440), 0)).toThrow(RangeError);
  });
});

describe('Spectrogram rendering helpers', () => {
  it('maps level to a colour that gets lighter with strength', () => {
    expect(levelColour(0)).toBe('#0a0d12');
    expect(levelColour(1)).toContain('hsl');
    // Clamped, so a stray value cannot produce an invalid colour.
    expect(levelColour(5)).toBe(levelColour(1));
    expect(levelColour(-5)).toBe(levelColour(0));
  });

  it('drops old columns so the buffer cannot grow without limit', () => {
    let columns: Array<{ timeMs: number; levels: number[] }> = [];
    for (let index = 0; index < 100; index += 1) {
      columns = pushColumn(columns, { timeMs: index, levels: [0] }, 60);
    }
    expect(columns).toHaveLength(60);
    // The newest survive, and they are the most recent ones.
    expect(columns[columns.length - 1]!.timeMs).toBe(99);
    expect(columns[0]!.timeMs).toBe(40);
  });

  it('refuses a nonsense buffer size', () => {
    expect(() => pushColumn([], { timeMs: 0, levels: [] }, 0)).toThrow(RangeError);
  });
});
