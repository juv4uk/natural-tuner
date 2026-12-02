import { describe, expect, it } from 'vitest';
import { computeSpectrum } from '../src/audio/spectrum';
import {
  averageBansaxSpectra,
  findBansaxSpectrumPeaks,
  summarizeBansaxCaptureFrames,
  type BansaxCaptureFrame,
} from '../src/core/bansax-capture';

function frame(overrides: Partial<BansaxCaptureFrame> = {}): BansaxCaptureFrame {
  return {
    yinHz: 177.5,
    yinPeriodicity: 0.9,
    mpmHz: 177.6,
    mpmClarity: 0.92,
    autocorrelationHz: 177.4,
    autocorrelationPeriodicity: 0.88,
    ...overrides,
  };
}

function toneFrame(sampleRate: number, frequencies: readonly number[]): Float32Array {
  const samples = new Float32Array(8192);
  for (let index = 0; index < samples.length; index += 1) {
    const t = index / sampleRate;
    samples[index] = frequencies.reduce(
      (sum, frequency, partial) => sum + Math.sin(2 * Math.PI * frequency * t) / (partial + 1),
      0,
    );
  }
  return samples;
}

describe('Bansax microphone capture aggregation', () => {
  it('uses medians of confidence-gated frames for each estimator independently', () => {
    const frames = [
      frame({ yinHz: 177.3, mpmHz: 177.4, autocorrelationHz: 177.2 }),
      frame({ yinHz: 177.5, mpmHz: 177.7, autocorrelationHz: 177.4 }),
      frame({ yinHz: 400, yinPeriodicity: 0.31, mpmHz: 177.6, autocorrelationHz: 177.5 }),
      frame({ yinHz: 177.4, mpmClarity: 0.2, autocorrelationPeriodicity: 0.4 }),
      frame({ yinHz: Number.NaN, yinPeriodicity: 1, mpmHz: null, autocorrelationHz: null }),
    ];

    const result = summarizeBansaxCaptureFrames(frames);

    expect(result.yinHz).toBeCloseTo(177.4, 8);
    expect(result.mpmHz).toBeCloseTo(177.6, 8);
    expect(result.autocorrelationHz).toBeCloseTo(177.4, 8);
    expect(result.yinFrameCount).toBe(3);
    expect(result.mpmFrameCount).toBe(3);
    expect(result.autocorrelationFrameCount).toBe(3);
    expect(result.validFrameCount).toBe(4);
    expect(result.totalFrameCount).toBe(5);
  });

  it('does not publish an estimator result with fewer than three reliable frames', () => {
    const result = summarizeBansaxCaptureFrames([
      frame(),
      frame({ yinHz: null, mpmHz: null, autocorrelationHz: null }),
      frame({ yinPeriodicity: 0.3, mpmClarity: 0.2, autocorrelationPeriodicity: 0.4 }),
    ]);

    expect(result.yinHz).toBeNull();
    expect(result.mpmHz).toBeNull();
    expect(result.autocorrelationHz).toBeNull();
    expect(result.validFrameCount).toBe(1);
  });

  it('detects alternating octave estimates and never invents a midpoint frequency', () => {
    const estimates = [177.5, 355, 177.5, 355, 177.5, 355];
    const result = summarizeBansaxCaptureFrames(estimates.map((frequency) => frame({
      yinHz: frequency,
      mpmHz: null,
      mpmClarity: null,
      autocorrelationHz: null,
      autocorrelationPeriodicity: null,
    })));

    expect(result.yinStability.status).toBe('octave-flip');
    expect(result.yinStability.frequencyHz).toBeNull();
    expect(result.yinHz).toBeNull();
    expect(result.yinStability.frameCount).toBe(6);
    expect(result.yinStability.largestGapCents).toBeCloseTo(1_200, 6);
    expect(result.yinStability.percentileSpreadCents).toBeCloseTo(1_200, 0);
  });

  it('keeps small pitch jitter stable and reports a log-domain centre', () => {
    const estimates = [177.3, 177.4, 177.5, 177.6, 177.7];
    const result = summarizeBansaxCaptureFrames(estimates.map((frequency) => frame({
      yinHz: frequency,
      mpmHz: null,
      mpmClarity: null,
      autocorrelationHz: null,
      autocorrelationPeriodicity: null,
    })));

    expect(result.yinStability.status).toBe('stable');
    expect(result.yinHz).toBeCloseTo(177.5, 1);
    expect(result.yinStability.madCents).toBeLessThan(5);
    expect(result.yinStability.percentileSpreadCents).toBeLessThan(10);
  });

  it('keeps MAD and percentile spread invariant under octave transposition', () => {
    const estimates = [177.1, 177.4, 177.5, 177.6, 177.9];
    const summarize = (values: number[]) => summarizeBansaxCaptureFrames(values.map((frequency) => frame({
      yinHz: frequency,
      mpmHz: null,
      mpmClarity: null,
      autocorrelationHz: null,
      autocorrelationPeriodicity: null,
    }))).yinStability;

    const lower = summarize(estimates);
    const upper = summarize(estimates.map((frequency) => frequency * 2));

    expect(upper.status).toBe(lower.status);
    expect(upper.madCents).toBeCloseTo(lower.madCents!, 8);
    expect(upper.percentileSpreadCents).toBeCloseTo(lower.percentileSpreadCents!, 8);
    expect(upper.frequencyHz).toBeCloseTo(lower.frequencyHz! * 2, 8);
  });

  it('does not let one isolated octave outlier move the dominant estimate', () => {
    const estimates = [177.4, 177.5, 177.6, 355];
    const result = summarizeBansaxCaptureFrames(estimates.map((frequency) => frame({
      yinHz: frequency,
      mpmHz: null,
      mpmClarity: null,
      autocorrelationHz: null,
      autocorrelationPeriodicity: null,
    })));

    expect(result.yinStability.status).toBe('stable');
    expect(result.yinStability.outlierFrameCount).toBe(1);
    expect(result.yinHz).toBeCloseTo(177.5, 1);
  });

  it('hides the centre of a broadly unstable pitch sweep', () => {
    const estimates = [170, 174, 180, 186, 192];
    const result = summarizeBansaxCaptureFrames(estimates.map((frequency) => frame({
      yinHz: frequency,
      mpmHz: null,
      mpmClarity: null,
      autocorrelationHz: null,
      autocorrelationPeriodicity: null,
    })));

    expect(result.yinStability.status).toBe('wide-spread');
    expect(result.yinHz).toBeNull();
    expect(result.yinStability.madCents).toBeGreaterThan(35);
  });

  it('averages multiple FFT windows before locating raw peaks', () => {
    const sampleRate = 48_000;
    const frames = [
      toneFrame(sampleRate, [177.5, 355, 532.5]),
      toneFrame(sampleRate, [177.5, 355, 532.5]),
      toneFrame(sampleRate, [177.5, 355, 532.5]),
    ];
    const spectrum = averageBansaxSpectra(frames, sampleRate);
    expect(spectrum).not.toBeNull();
    expect(spectrum!.fftSize).toBe(8192);

    const peaks = findBansaxSpectrumPeaks(spectrum!, { maxPeaks: 8 });
    expect(peaks.length).toBeGreaterThanOrEqual(3);
    expect(peaks[0]!.frequencyHz).toBeCloseTo(177.5, 0);
    expect(peaks[1]!.frequencyHz).toBeCloseTo(355, 0);
    expect(peaks[2]!.frequencyHz).toBeCloseTo(532.5, 0);
    expect(peaks[0]!.levelDb).toBeCloseTo(0, 8);
    expect(peaks[1]!.levelDb).toBeLessThan(peaks[0]!.levelDb);
    expect(peaks[2]!.levelDb).toBeLessThan(peaks[1]!.levelDb);
  });

  it('returns no peaks for silent frames', () => {
    const silent = new Float32Array(8192);
    const spectrum = computeSpectrum(silent, 48_000);
    expect(spectrum).not.toBeNull();
    expect(findBansaxSpectrumPeaks(spectrum!)).toEqual([]);
  });

  it('rejects an invalid minimum frame count', () => {
    expect(() => summarizeBansaxCaptureFrames([], 0)).toThrow(/1…100/u);
  });
});
