import { describe, expect, it } from 'vitest';
import { computeSpectrum } from '../src/audio/spectrum';
import {
  computeSpectrogramFrame,
  spectrogramFrameFromSpectrum,
  SpectrogramHistory,
} from '../src/audio/spectrogram';

const SAMPLE_RATE = 48_000;
const FFT_SIZE = 8192;

function tone(
  frequencyHz: number,
  amplitude = 0.5,
  dcOffset = 0,
  sampleRateHz = SAMPLE_RATE,
  size = FFT_SIZE,
): Float32Array {
  return Float32Array.from(
    { length: size },
    (_, index) => dcOffset + amplitude * Math.sin((2 * Math.PI * frequencyHz * index) / sampleRateHz),
  );
}

function peakNear(frame: NonNullable<ReturnType<typeof computeSpectrogramFrame>>, frequencyHz: number): number {
  const expectedBin = Math.round(frequencyHz / frame.binHz) - frame.firstBin;
  let peak = -Infinity;
  for (let index = Math.max(0, expectedBin - 2); index <= Math.min(frame.magnitudesDb.length - 1, expectedBin + 2); index += 1) {
    peak = Math.max(peak, frame.magnitudesDb[index]!);
  }
  return peak;
}

describe('computeSpectrogramFrame', () => {
  it('places a steady sine near its physical frequency', () => {
    const frame = computeSpectrogramFrame(tone(440), SAMPLE_RATE, 12);
    expect(frame).not.toBeNull();
    expect(frame!.binHz).toBeCloseTo(SAMPLE_RATE / FFT_SIZE, 8);
    expect(peakNear(frame!, 440)).toBeGreaterThan(-8);
    expect(peakNear(frame!, 1_760)).toBeLessThan(-35);
  });

  it('keeps magnitude on an absolute dBFS scale rather than normalising every frame', () => {
    const loud = computeSpectrogramFrame(tone(440, 0.5), SAMPLE_RATE, 0);
    const quiet = computeSpectrogramFrame(tone(440, 0.05), SAMPLE_RATE, 1);
    expect(loud).not.toBeNull();
    expect(quiet).not.toBeNull();
    expect(peakNear(loud!, 440)).toBeCloseTo(-6, 0);
    expect(peakNear(quiet!, 440)).toBeCloseTo(-26, 0);
    expect(peakNear(loud!, 440) - peakNear(quiet!, 440)).toBeCloseTo(20, 0);
  });

  it('removes a DC offset before the Hann window', () => {
    const frame = computeSpectrogramFrame(tone(440, 0.5, 0.4), SAMPLE_RATE, 0);
    expect(frame).not.toBeNull();
    expect(peakNear(frame!, 440)).toBeGreaterThan(-8);
    expect(frame!.magnitudesDb[0]).toBeLessThan(-30);
  });

  it('uses the configured dB floor for silence', () => {
    const frame = computeSpectrogramFrame(new Float32Array(FFT_SIZE), SAMPLE_RATE, 0, { floorDb: -84 });
    expect(frame).not.toBeNull();
    expect(Array.from(frame!.magnitudesDb).every((value) => value === -84)).toBe(true);
  });

  it('returns null for an unusable PCM window and rejects invalid display settings', () => {
    expect(computeSpectrogramFrame(new Float32Array(256), SAMPLE_RATE, 0)).toBeNull();
    expect(computeSpectrogramFrame(tone(440), 0, 0)).toBeNull();
    expect(() => computeSpectrogramFrame(tone(440), SAMPLE_RATE, 0, { floorDb: 0 })).toThrow(RangeError);
  });

  it('rejects timestamps and non-finite samples rather than poisoning the FFT', () => {
    expect(() => computeSpectrogramFrame(tone(440), SAMPLE_RATE, -1)).toThrow(RangeError);
    const invalid = tone(440);
    invalid[20] = Number.NaN;
    expect(computeSpectrogramFrame(invalid, SAMPLE_RATE, 0)).toBeNull();
  });
});

describe('spectrogramFrameFromSpectrum', () => {
  it('reuses an existing FFT result and preserves absolute dBFS', () => {
    const spectrum = computeSpectrum(tone(440), SAMPLE_RATE, { maxSize: FFT_SIZE });
    expect(spectrum).not.toBeNull();
    const frame = spectrogramFrameFromSpectrum(spectrum!, SAMPLE_RATE, 80);
    expect(frame).not.toBeNull();
    expect(peakNear(frame!, 440)).toBeCloseTo(-6, 0);

    const history = new SpectrogramHistory({ maxFrames: 2 });
    const stored = history.pushSpectrum(spectrum!, SAMPLE_RATE, 80);
    expect(stored?.magnitudesDb).toEqual(frame!.magnitudesDb);
    expect(history.getFrames()).toHaveLength(1);
  });
});

describe('SpectrogramHistory', () => {
  it('retains only the newest frames in chronological order', () => {
    const history = new SpectrogramHistory({ maxFrames: 3 });
    for (let time = 0; time < 5; time += 1) {
      history.push(tone(440 + time), SAMPLE_RATE, time * 40);
    }

    expect(history.frameCount).toBe(3);
    expect(history.getFrames().map((frame) => frame.atMs)).toEqual([80, 120, 160]);
  });

  it('accepts precomputed spectra with the same monotonic timestamp contract', () => {
    const spectrum = computeSpectrum(tone(440), SAMPLE_RATE, { maxSize: FFT_SIZE });
    expect(spectrum).not.toBeNull();
    const history = new SpectrogramHistory();
    history.pushSpectrum(spectrum!, SAMPLE_RATE, 100);
    expect(() => history.pushSpectrum(spectrum!, SAMPLE_RATE, 100)).toThrow(RangeError);
  });

  it('clears incompatible frequency grids instead of mixing them', () => {
    const history = new SpectrogramHistory({ maxFrames: 8 });
    history.push(tone(440), SAMPLE_RATE, 0);
    history.push(tone(440, 0.5, 0, 44_100), 44_100, 40);

    expect(history.frameCount).toBe(1);
    expect(history.getFrames()[0]!.sampleRateHz).toBe(44_100);
  });

  it('requires strictly increasing timestamps', () => {
    const history = new SpectrogramHistory();
    history.push(tone(440), SAMPLE_RATE, 100);
    expect(() => history.push(tone(440), SAMPLE_RATE, 100)).toThrow(RangeError);
    expect(() => history.push(tone(440), SAMPLE_RATE, 99)).toThrow(RangeError);
  });

  it('clears its time origin and stored frames explicitly', () => {
    const history = new SpectrogramHistory();
    history.push(tone(440), SAMPLE_RATE, 100);
    history.clear();
    expect(history.frameCount).toBe(0);
    expect(history.getFrames()).toEqual([]);
    expect(() => history.push(tone(440), SAMPLE_RATE, 0)).not.toThrow();
  });

  it('validates its bounded memory budget', () => {
    expect(() => new SpectrogramHistory({ maxFrames: 0 })).toThrow(RangeError);
    expect(() => new SpectrogramHistory({ maxFrames: 4_097 })).toThrow(RangeError);
    expect(() => new SpectrogramHistory({ maxSize: 256 })).toThrow(RangeError);
  });
});
