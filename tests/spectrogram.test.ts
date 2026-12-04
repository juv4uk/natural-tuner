import { describe, expect, it } from 'vitest';
import {
  buildSpectrogramRaster,
  computeSpectrogram,
  magnitudeToDb,
} from '../src/prototypes/spectrogram';

function tone(frequencyHz: number, sampleRateHz: number, seconds: number): Float32Array {
  const samples = new Float32Array(Math.floor(sampleRateHz * seconds));
  for (let i = 0; i < samples.length; i += 1) {
    samples[i] = Math.sin((2 * Math.PI * frequencyHz * i) / sampleRateHz);
  }
  return samples;
}

describe('computeSpectrogram', () => {
  it('places the strongest energy near the frequency of a stable sine', () => {
    const sampleRate = 16_000;
    const spec = computeSpectrogram(tone(440, sampleRate, 1), sampleRate, {
      fftSize: 2048,
      hopSize: 512,
    });

    expect(spec).not.toBeNull();
    const frame = spec!.frames[Math.floor(spec!.frames.length / 2)]!;
    const targetBin = Math.round(440 / spec!.binHz);
    const target = Math.max(...frame.magnitudes.slice(targetBin - 1, targetBin + 2));
    const distant = frame.magnitudes[Math.round(1500 / spec!.binHz)]!;
    expect(target).toBeGreaterThan(distant * 100);
    expect(frame.timeMs).toBeGreaterThan(0);
  });

  it('bounds long recordings and retains both ends of the time range', () => {
    const sampleRate = 16_000;
    const samples = tone(440, sampleRate, 4);
    const spec = computeSpectrogram(samples, sampleRate, {
      fftSize: 1024,
      hopSize: 128,
      maxFrames: 9,
    });

    expect(spec).not.toBeNull();
    expect(spec!.frames).toHaveLength(9);
    expect(spec!.frames[0]!.startSample).toBe(0);
    expect(spec!.frames.at(-1)!.startSample).toBe(
      Math.floor((samples.length - 1024) / 128) * 128,
    );
  });

  it('uses the most recent window when only one frame is requested', () => {
    const sampleRate = 16_000;
    const samples = tone(440, sampleRate, 1);
    const spec = computeSpectrogram(samples, sampleRate, {
      fftSize: 1024,
      hopSize: 256,
      maxFrames: 1,
    });

    expect(spec).not.toBeNull();
    expect(spec!.frames).toHaveLength(1);
    expect(spec!.frames[0]!.startSample).toBe(
      Math.floor((samples.length - 1024) / 256) * 256,
    );
  });

  it('returns null when there is not enough PCM or the sample rate is invalid', () => {
    expect(computeSpectrogram(new Float32Array(511), 16_000)).toBeNull();
    expect(computeSpectrogram(new Float32Array(2048), 0)).toBeNull();
  });

  it('rejects invalid frame settings', () => {
    const samples = new Float32Array(4096);
    expect(() => computeSpectrogram(samples, 16_000, { fftSize: 1000 })).toThrow(RangeError);
    expect(() => computeSpectrogram(samples, 16_000, { hopSize: 0 })).toThrow(RangeError);
    expect(() => computeSpectrogram(samples, 16_000, { maxFrames: 5000 })).toThrow(RangeError);
  });
});

describe('magnitudeToDb', () => {
  it('converts amplitude ratios and applies an explicit floor', () => {
    expect(magnitudeToDb(1)).toBeCloseTo(0, 8);
    expect(magnitudeToDb(0.5)).toBeCloseTo(-6.0206, 3);
    expect(magnitudeToDb(0, -80)).toBe(-80);
  });

  it('rejects invalid dB and reference ranges', () => {
    expect(() => magnitudeToDb(0.5, 0)).toThrow(RangeError);
    expect(() => magnitudeToDb(0.5, -90, 0)).toThrow(RangeError);
  });
});

describe('buildSpectrogramRaster', () => {
  it('renders a bounded RGBA image with the tone brighter than distant bins', () => {
    const sampleRate = 16_000;
    const spec = computeSpectrogram(tone(440, sampleRate, 1), sampleRate, {
      fftSize: 2048,
      hopSize: 512,
      maxFrames: 24,
    })!;
    const raster = buildSpectrogramRaster(spec, {
      width: 80,
      height: 128,
      minFrequencyHz: 100,
      maxFrequencyHz: 7000,
      minDb: -90,
      maxDb: 0,
      frequencyScale: 'log',
    });

    expect(raster.data).toHaveLength(80 * 128 * 4);
    const toneY = Math.round(
      (Math.log(7000 / 440) / Math.log(7000 / 100)) * 127,
    );
    const tonePixel = (toneY * 80 + 40) * 4;
    const otherY = Math.round(
      (Math.log(7000 / 1800) / Math.log(7000 / 100)) * 127,
    );
    const otherPixel = (otherY * 80 + 40) * 4;
    expect(raster.data[tonePixel]).toBeGreaterThan(raster.data[otherPixel]!);
    expect(raster.data[tonePixel + 3]).toBe(255);
  });

  it('renders silence at the floor, not as a strong signal', () => {
    const silence = computeSpectrogram(new Float32Array(4096), 16_000, {
      fftSize: 1024,
      hopSize: 256,
    })!;
    const raster = buildSpectrogramRaster(silence, {
      width: 16,
      height: 32,
      minFrequencyHz: 100,
      maxFrequencyHz: 7000,
    });

    for (let i = 0; i < raster.data.length; i += 4) {
      expect(raster.data[i]).toBe(0);
      expect(raster.data[i + 3]).toBe(255);
    }
  });

  it('rejects invalid frequency and pixel ranges', () => {
    const spec = computeSpectrogram(new Float32Array(4096), 16_000, {
      fftSize: 1024,
      hopSize: 256,
    })!;
    expect(() => buildSpectrogramRaster(spec, { width: 0 })).toThrow(RangeError);
    expect(() => buildSpectrogramRaster(spec, {
      minFrequencyHz: 8000,
      maxFrequencyHz: 7000,
    })).toThrow(RangeError);
  });
});
