import { describe, expect, it } from 'vitest';
import { computeSpectrum } from '../src/audio/spectrum';
import {
  createSpectrogramBuffer,
  pushSpectrum,
  rowForFrequency,
} from '../src/core/spectrogram';

const RATE = 48_000;
const FFT_SIZE = 4096;
const HOP_SIZE = 1024;

function steppedTone(): Float32Array {
  const samples = new Float32Array(8192);
  let phase = 0;
  for (let index = 0; index < samples.length; index += 1) {
    const frequency = index < samples.length / 2 ? 234.375 : 937.5;
    samples[index] = 0.5 * Math.sin(phase);
    phase += (2 * Math.PI * frequency) / RATE;
  }
  return samples;
}

function brightestRow(buffer: ReturnType<typeof createSpectrogramBuffer>, column: number): number {
  let brightest = Number.NEGATIVE_INFINITY;
  let row = 0;
  for (let index = 0; index < buffer.height; index += 1) {
    const value = buffer.data[column * buffer.height + index]!;
    if (value > brightest) {
      brightest = value;
      row = index;
    }
  }
  return row;
}

describe('STFT → existing spectrogram buffer', () => {
  it('feeds overlapping windows into one chronological frequency-over-time buffer', () => {
    const samples = steppedTone();
    const buffer = createSpectrogramBuffer({
      minHz: 80,
      maxHz: 3000,
      width: 16,
      height: 96,
      minDb: -80,
      maxDb: -10,
      logFrequency: true,
    });

    for (let start = 0; start + FFT_SIZE <= samples.length; start += HOP_SIZE) {
      const frame = samples.subarray(start, start + FFT_SIZE);
      pushSpectrum(buffer, computeSpectrum(frame, RATE, { maxSize: FFT_SIZE }));
    }

    expect(buffer.filled).toBe(5);
    expect(buffer.cursor).toBe(5);
    const firstPeakRow = brightestRow(buffer, 0);
    const lastPeakRow = brightestRow(buffer, 4);
    expect(firstPeakRow).toBeLessThan(rowForFrequency(buffer, 500));
    expect(lastPeakRow).toBeGreaterThan(rowForFrequency(buffer, 500));
    expect(lastPeakRow - firstPeakRow).toBeGreaterThan(15);
  });


  it('keeps absolute amplitude in dBFS mode while relative mode cancels level differences', () => {
    const makeTone = (amplitude: number) => {
      const samples = new Float32Array(FFT_SIZE);
      for (let index = 0; index < samples.length; index += 1) {
        samples[index] = amplitude * Math.sin((2 * Math.PI * 468.75 * index) / RATE);
      }
      return computeSpectrum(samples, RATE, { maxSize: FFT_SIZE })!;
    };
    const loudSpectrum = makeTone(0.5);
    const quietSpectrum = makeTone(0.05);
    const options = { minHz: 400, maxHz: 600, width: 2, height: 8, minDb: -80, maxDb: 0 };
    const loudDbfs = createSpectrogramBuffer({ ...options, levelScale: 'dBFS' });
    const quietDbfs = createSpectrogramBuffer({ ...options, levelScale: 'dBFS' });
    pushSpectrum(loudDbfs, loudSpectrum);
    pushSpectrum(quietDbfs, quietSpectrum);
    const row = rowForFrequency(loudDbfs, 468.75);
    const loudLevel = loudDbfs.data[(loudDbfs.cursor - 1) * loudDbfs.height + row]!;
    const quietLevel = quietDbfs.data[(quietDbfs.cursor - 1) * quietDbfs.height + row]!;
    expect(loudLevel).toBeCloseTo(-6.02, 0);
    expect(quietLevel).toBeCloseTo(-26.02, 0);
    expect(loudLevel - quietLevel).toBeCloseTo(20, 0);

    const loudRelative = createSpectrogramBuffer(options);
    const quietRelative = createSpectrogramBuffer(options);
    pushSpectrum(loudRelative, loudSpectrum);
    pushSpectrum(quietRelative, quietSpectrum);
    expect(Array.from(loudRelative.data)).toEqual(Array.from(quietRelative.data));
  });

  it('writes silence at the configured floor instead of inventing a spectral peak', () => {
    const buffer = createSpectrogramBuffer({
      minHz: 80,
      maxHz: 8000,
      width: 4,
      height: 32,
    });
    const spectrum = computeSpectrum(new Float32Array(FFT_SIZE), RATE, { maxSize: FFT_SIZE });

    expect(spectrum).not.toBeNull();
    pushSpectrum(buffer, spectrum);
    expect(buffer.data.every((value) => value === buffer.minDb)).toBe(true);
  });

  it('keeps harmonic components in their own frequency rows', () => {
    const samples = new Float32Array(FFT_SIZE);
    let phase = 0;
    for (let index = 0; index < samples.length; index += 1) {
      phase += (2 * Math.PI * 234.375) / RATE;
      samples[index] = 0.25 * Math.sin(phase) + 0.5 * Math.sin(2 * phase) + 0.2 * Math.sin(3 * phase);
    }
    const buffer = createSpectrogramBuffer({
      minHz: 80,
      maxHz: 3000,
      width: 4,
      height: 96,
      minDb: -80,
      maxDb: -10,
    });
    pushSpectrum(buffer, computeSpectrum(samples, RATE, { maxSize: FFT_SIZE }));

    const column = buffer.cursor - 1;
    for (const frequency of [234.375, 468.75, 703.125]) {
      const row = rowForFrequency(buffer, frequency);
      expect(buffer.data[column * buffer.height + row]).toBeGreaterThan(buffer.minDb);
    }
  });
});
