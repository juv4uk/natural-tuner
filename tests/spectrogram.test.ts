import { describe, expect, it } from 'vitest';
import {
  computeSpectrogram,
  dominantHarmonics,
  rowFrequencyHz,
  spectrogramPixels,
} from '../src/prototypes/spectrogram';

const RATE = 44_100;

function tone(frequencyHz: number, seconds = 0.2, amplitude = 0.5, harmonics: number[] = [1]): Float32Array {
  const count = Math.round(RATE * seconds);
  const out = new Float32Array(count);
  const norm = harmonics.reduce((a, b) => a + b, 0) || 1;
  for (let index = 0; index < count; index += 1) {
    const t = index / RATE;
    let value = 0;
    harmonics.forEach((weight, order) => {
      value += weight * Math.sin(2 * Math.PI * frequencyHz * (order + 1) * t);
    });
    out[index] = (amplitude * value) / norm;
  }
  return out;
}

describe('spectrogram frames', () => {
  it('puts a 440 Hz tone in the 440 Hz row', () => {
    const spectrogram = computeSpectrogram(tone(440), RATE, { windowSize: 2048, hopSize: 512 });
    const peak = dominantHarmonics(spectrogram, 1)[0]!;
    expect(peak).toBeGreaterThan(430);
    expect(peak).toBeLessThan(450);
  });

  it('finds the harmonics of a rich tone, not just the fundamental', () => {
    const spectrogram = computeSpectrogram(tone(220, 0.2, 0.5, [1, 0.8, 0.6, 0.4]), RATE, {
      windowSize: 2048,
      hopSize: 512,
      maxFrequencyHz: 2000,
    });
    const peaks = dominantHarmonics(spectrogram, 4);
    // 220, 440, 660, 880 Hz — each within one bin of the truth.
    const expected = [220, 440, 660, 880];
    for (const [index, target] of expected.entries()) {
      expect(Math.abs(peaks[index]! - target)).toBeLessThan(30);
    }
  });

  it('keeps quiet frames quiet and loud frames loud', () => {
    const loud = computeSpectrogram(tone(440, 0.2, 0.9), RATE, { windowSize: 1024 });
    const quiet = computeSpectrogram(tone(440, 0.2, 0.05), RATE, { windowSize: 1024 });
    const loudPeak = Math.max(...loud.frames.map((frame) => Math.max(...frame.magnitudesDb)));
    const quietPeak = Math.max(...quiet.frames.map((frame) => Math.max(...frame.magnitudesDb)));
    expect(loudPeak).toBeGreaterThan(quietPeak + 20);
  });

  it('returns no frames for a buffer shorter than one window', () => {
    const spectrogram = computeSpectrogram(new Float32Array(100), RATE, { windowSize: 1024 });
    expect(spectrogram.frames).toHaveLength(0);
    expect(spectrogramPixels(spectrogram)).toHaveLength(0);
  });

  it('clamps every magnitude into the display range', () => {
    const spectrogram = computeSpectrogram(tone(440), RATE, { windowSize: 1024, floorDb: -80, ceilingDb: -20 });
    for (const frame of spectrogram.frames) {
      for (const value of frame.magnitudesDb) {
        expect(value).toBeGreaterThanOrEqual(-80);
        expect(value).toBeLessThanOrEqual(-20);
      }
    }
  });

  it('advances time by the hop, not by the window', () => {
    const spectrogram = computeSpectrogram(tone(440, 0.2), RATE, { windowSize: 1024, hopSize: 256 });
    const first = spectrogram.frames[0]!.timeSeconds;
    const second = spectrogram.frames[1]!.timeSeconds;
    expect(second - first).toBeCloseTo(256 / RATE, 6);
  });

  it('rejects a window size that is not a power of two', () => {
    expect(() => computeSpectrogram(tone(440), RATE, { windowSize: 1000 })).toThrow(RangeError);
  });

  it('rejects a hop larger than the window', () => {
    expect(() => computeSpectrogram(tone(440), RATE, { windowSize: 1024, hopSize: 2048 })).toThrow(RangeError);
  });
});

describe('spectrogram geometry', () => {
  it('maps rows to frequencies from the bottom up', () => {
    const spectrogram = computeSpectrogram(tone(440), RATE, { windowSize: 1024 });
    expect(rowFrequencyHz(spectrogram, 0)).toBeCloseTo(spectrogram.minFrequencyHz, 6);
    expect(rowFrequencyHz(spectrogram, 1)).toBeGreaterThan(rowFrequencyHz(spectrogram, 0));
  });

  it('gives one pixel per frame and row', () => {
    const spectrogram = computeSpectrogram(tone(440, 0.1), RATE, { windowSize: 1024, hopSize: 512 });
    const bins = spectrogram.frames[0]!.magnitudesDb.length;
    expect(spectrogramPixels(spectrogram)).toHaveLength(spectrogram.frames.length * bins);
  });

  it('keeps brightness inside 0..1', () => {
    const spectrogram = computeSpectrogram(tone(440, 0.1), RATE, { windowSize: 1024 });
    for (const pixel of spectrogramPixels(spectrogram)) {
      expect(pixel.brightness).toBeGreaterThanOrEqual(0);
      expect(pixel.brightness).toBeLessThanOrEqual(1);
    }
  });
});
