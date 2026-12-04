import { describe, expect, it } from 'vitest';
import { buildSpectrogram, spectrogramIntensity } from '../src/audio/spectrogram';

const SAMPLE_RATE = 8_000;

function sine(frequencyHz: number, length: number, amplitude = 0.5): Float32Array {
  const samples = new Float32Array(length);
  for (let index = 0; index < length; index += 1) {
    samples[index] = amplitude * Math.sin((2 * Math.PI * frequencyHz * index) / SAMPLE_RATE);
  }
  return samples;
}

function risingGlissando(length: number): Float32Array {
  const samples = new Float32Array(length);
  let phase = 0;
  for (let index = 0; index < length; index += 1) {
    const timeSeconds = index / SAMPLE_RATE;
    const frequencyHz = 500 + 400 * (timeSeconds / (length / SAMPLE_RATE));
    phase += (2 * Math.PI * frequencyHz) / SAMPLE_RATE;
    samples[index] = 0.6 * Math.sin(phase);
  }
  return samples;
}

function peakFrequencyHz(
  magnitudesDb: Float32Array,
  firstBin: number,
  binHz: number,
): number {
  let peakIndex = 0;
  for (let index = 1; index < magnitudesDb.length; index += 1) {
    if (magnitudesDb[index]! > magnitudesDb[peakIndex]!) peakIndex = index;
  }
  return (firstBin + peakIndex) * binHz;
}

describe('time-frequency spectrogram', () => {
  it('returns null until a complete FFT window is available', () => {
    expect(buildSpectrogram(new Float32Array(1023), SAMPLE_RATE, { windowSize: 1024 })).toBeNull();
    expect(buildSpectrogram(sine(440, 2048), 0, { windowSize: 1024 })).toBeNull();
  });

  it('uses overlapping Hann-windowed frames with correct centre timestamps', () => {
    const data = buildSpectrogram(sine(468.75, 4096), SAMPLE_RATE, {
      windowSize: 1024,
      hopSize: 256,
      maxFrames: 20,
    });

    expect(data).not.toBeNull();
    expect(data!.frames).toHaveLength(13);
    expect(data!.binHz).toBeCloseTo(SAMPLE_RATE / 1024, 8);
    expect(data!.frames[0]!.timeSeconds).toBeCloseTo(1024 / 2 / SAMPLE_RATE, 8);
    expect(data!.frames[1]!.timeSeconds - data!.frames[0]!.timeSeconds).toBeCloseTo(256 / SAMPLE_RATE, 8);
  });

  it('shows the tone at its expected frequency bin', () => {
    const toneHz = 468.75;
    const data = buildSpectrogram(sine(toneHz, 4096), SAMPLE_RATE, {
      windowSize: 1024,
      hopSize: 1024,
      minFrequencyHz: 100,
      maxFrequencyHz: 2_000,
    });

    expect(data).not.toBeNull();
    const frame = data!.frames[0]!;
    expect(peakFrequencyHz(frame.magnitudesDb, data!.firstBin, data!.binHz)).toBeCloseTo(toneHz, 4);
    expect(Math.max(...frame.magnitudesDb)).toBeGreaterThan(-8);
    expect(Math.max(...frame.magnitudesDb)).toBeLessThan(0);
  });

  it('shows a rising glissando as a higher-frequency ridge over time', () => {
    const data = buildSpectrogram(risingGlissando(12_000), SAMPLE_RATE, {
      windowSize: 1024,
      hopSize: 256,
      minFrequencyHz: 200,
      maxFrequencyHz: 2_000,
    });

    expect(data).not.toBeNull();
    const first = data!.frames[0]!;
    const last = data!.frames[data!.frames.length - 1]!;
    const firstPeak = peakFrequencyHz(first.magnitudesDb, data!.firstBin, data!.binHz);
    const lastPeak = peakFrequencyHz(last.magnitudesDb, data!.firstBin, data!.binHz);
    expect(last.timeSeconds).toBeGreaterThan(first.timeSeconds);
    expect(lastPeak).toBeGreaterThan(firstPeak + 250);
  });

  it('keeps only the newest columns when the frame cap is reached', () => {
    const data = buildSpectrogram(sine(468.75, 12_000), SAMPLE_RATE, {
      windowSize: 1024,
      hopSize: 256,
      maxFrames: 3,
    });

    expect(data).not.toBeNull();
    expect(data!.frames).toHaveLength(3);
    expect(data!.frames[0]!.timeSeconds).toBeGreaterThan(0.25);
    expect(data!.frames[2]!.timeSeconds).toBeGreaterThan(data!.frames[0]!.timeSeconds);
  });

  it('maps silence to the configured noise floor instead of a false bright ridge', () => {
    const data = buildSpectrogram(new Float32Array(2048), SAMPLE_RATE, {
      windowSize: 1024,
      hopSize: 512,
      floorDb: -80,
      ceilingDb: 0,
    });

    expect(data).not.toBeNull();
    expect([...data!.frames[0]!.magnitudesDb].every((value) => value === -80)).toBe(true);
  });

  it('limits the frequency bins to the requested display range', () => {
    const data = buildSpectrogram(sine(468.75, 4096), SAMPLE_RATE, {
      windowSize: 1024,
      minFrequencyHz: 300,
      maxFrequencyHz: 900,
    });

    expect(data).not.toBeNull();
    expect(data!.frequencyMinHz).toBeGreaterThanOrEqual(300);
    expect(data!.frequencyMaxHz).toBeLessThanOrEqual(900);
    expect(data!.frames[0]!.magnitudesDb.length).toBeGreaterThan(1);
  });

  it('rejects invalid FFT, hop, frequency and display-range options', () => {
    const samples = sine(440, 4096);
    expect(() => buildSpectrogram(samples, SAMPLE_RATE, { windowSize: 1000 })).toThrow(RangeError);
    expect(() => buildSpectrogram(samples, SAMPLE_RATE, { windowSize: 1024, hopSize: 0 })).toThrow(RangeError);
    expect(() => buildSpectrogram(samples, SAMPLE_RATE, { maxFrequencyHz: SAMPLE_RATE })).toThrow(RangeError);
    expect(() => buildSpectrogram(samples, SAMPLE_RATE, { floorDb: 0, ceilingDb: -10 })).toThrow(RangeError);
    expect(() => buildSpectrogram(samples, SAMPLE_RATE, { maxFrames: 513 })).toThrow(RangeError);
  });

  it('rejects non-finite PCM rather than drawing a corrupt column', () => {
    const samples = sine(440, 2048);
    samples[1200] = Number.NaN;
    expect(() => buildSpectrogram(samples, SAMPLE_RATE, { windowSize: 1024 })).toThrow(TypeError);
  });
});

describe('spectrogram display intensity', () => {
  it('normalizes floor, midpoint and ceiling to 0..1', () => {
    expect(spectrogramIntensity(-96)).toBe(0);
    expect(spectrogramIntensity(-48)).toBeCloseTo(0.5, 8);
    expect(spectrogramIntensity(0)).toBe(1);
  });

  it('clamps out-of-range values and treats non-finite dB as silence', () => {
    expect(spectrogramIntensity(-120)).toBe(0);
    expect(spectrogramIntensity(12)).toBe(1);
    expect(spectrogramIntensity(Number.NaN)).toBe(0);
  });

  it('rejects an invalid display range', () => {
    expect(() => spectrogramIntensity(-20, -10, -10)).toThrow(RangeError);
  });
});
