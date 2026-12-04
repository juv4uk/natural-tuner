import { describe, expect, it } from 'vitest';
import { computeSpectrogram } from '../src/prototypes/spectrogram';

const RATE = 48_000;
const FRAME = 1024;
const HOP = 512;
const BIN_HZ = RATE / FRAME;

function sine(frequencyHz: number, length: number, amplitude = 0.5): Float32Array {
  const samples = new Float32Array(length);
  for (let index = 0; index < length; index += 1) {
    samples[index] = amplitude * Math.sin((2 * Math.PI * frequencyHz * index) / RATE);
  }
  return samples;
}

function peakBin(levelsDb: Float32Array): number {
  let peak = 1;
  for (let index = 2; index < levelsDb.length; index += 1) {
    if (levelsDb[index]! > levelsDb[peak]!) peak = index;
  }
  return peak;
}

describe('computeSpectrogram', () => {
  it('builds overlapping time columns using the shared Hann-windowed FFT', () => {
    const result = computeSpectrogram(sine(468.75, 4096), RATE, {
      frameSize: FRAME,
      hopSize: HOP,
    });

    expect(result).not.toBeNull();
    expect(result!.frames).toHaveLength(7);
    expect(result!.binHz).toBeCloseTo(BIN_HZ, 8);
    expect(result!.frames[0]!.timeSeconds).toBeCloseTo(FRAME / (2 * RATE), 8);
    for (let index = 1; index < result!.frames.length; index += 1) {
      expect(result!.frames[index]!.timeSeconds).toBeGreaterThan(result!.frames[index - 1]!.timeSeconds);
      expect(result!.frames[index]!.timeSeconds - result!.frames[index - 1]!.timeSeconds)
        .toBeCloseTo(HOP / RATE, 8);
    }
  });

  it('places a steady sine in its expected frequency bin', () => {
    const result = computeSpectrogram(sine(468.75, FRAME), RATE, {
      frameSize: FRAME,
      hopSize: FRAME,
      maxFrames: 1,
    });

    expect(result).not.toBeNull();
    const bin = peakBin(result!.frames[0]!.levelsDb);
    expect(bin * result!.binHz).toBeCloseTo(468.75, 5);
  });

  it('moves the spectral ridge when the input frequency changes', () => {
    const samples = new Float32Array(8192);
    let phase = 0;
    for (let index = 0; index < samples.length; index += 1) {
      const frequency = index < samples.length / 2 ? 468.75 : 937.5;
      samples[index] = 0.5 * Math.sin(phase);
      phase += (2 * Math.PI * frequency) / RATE;
    }

    const result = computeSpectrogram(samples, RATE, {
      frameSize: FRAME,
      hopSize: HOP,
    });

    expect(result).not.toBeNull();
    const early = result!.frames.filter((frame) => frame.timeSeconds < 0.07);
    const late = result!.frames.filter((frame) => frame.timeSeconds > 0.12);
    expect(early.length).toBeGreaterThan(0);
    expect(late.length).toBeGreaterThan(0);
    expect(peakBin(late[late.length - 1]!.levelsDb) * result!.binHz)
      .toBeGreaterThan(peakBin(early[0]!.levelsDb) * result!.binHz);
  });

  it('keeps absolute dBFS differences instead of normalising each frame', () => {
    const loud = computeSpectrogram(sine(468.75, FRAME, 0.5), RATE, {
      frameSize: FRAME,
      hopSize: FRAME,
      maxFrames: 1,
    });
    const quiet = computeSpectrogram(sine(468.75, FRAME, 0.25), RATE, {
      frameSize: FRAME,
      hopSize: FRAME,
      maxFrames: 1,
    });

    expect(loud).not.toBeNull();
    expect(quiet).not.toBeNull();
    const bin = 10;
    expect(loud!.frames[0]!.levelsDb[bin]! - quiet!.frames[0]!.levelsDb[bin]!)
      .toBeCloseTo(6.0206, 1);
    expect(loud!.frames[0]!.levelsDb[bin]).toBeCloseTo(-6.0206, 1);
  });

  it('maps silence to the configured floor rather than a false bright note', () => {
    const result = computeSpectrogram(new Float32Array(FRAME * 2), RATE, {
      frameSize: FRAME,
      hopSize: HOP,
      minDecibels: -84,
    });

    expect(result).not.toBeNull();
    for (const frame of result!.frames) {
      expect(Math.max(...frame.levelsDb)).toBe(-84);
    }
  });

  it('retains only the newest bounded columns while preserving source time', () => {
    const result = computeSpectrogram(sine(468.75, 8192), RATE, {
      frameSize: FRAME,
      hopSize: HOP,
      maxFrames: 3,
      startTimeSeconds: 10,
    });

    expect(result).not.toBeNull();
    expect(result!.frames).toHaveLength(3);
    expect(result!.frames[0]!.timeSeconds).toBeGreaterThan(10.1);
    expect(result!.frames[2]!.timeSeconds).toBeGreaterThan(result!.frames[0]!.timeSeconds);
  });

  it('returns null for an invalid sample rate or a buffer without a complete frame', () => {
    expect(computeSpectrogram(sine(440, FRAME), 0, { frameSize: FRAME })).toBeNull();
    expect(computeSpectrogram(sine(440, FRAME - 1), RATE, { frameSize: FRAME })).toBeNull();
  });

  it('rejects malformed STFT configuration', () => {
    expect(() => computeSpectrogram(sine(440, FRAME), RATE, { frameSize: 1000 })).toThrow(RangeError);
    expect(() => computeSpectrogram(sine(440, FRAME), RATE, { frameSize: FRAME, hopSize: 0 })).toThrow(RangeError);
    expect(() => computeSpectrogram(sine(440, FRAME), RATE, {
      frameSize: FRAME,
      minDecibels: 0,
      maxDecibels: -90,
    })).toThrow(RangeError);
  });
});
