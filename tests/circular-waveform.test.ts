import { describe, expect, it } from 'vitest';
import {
  buildPhaseLockedWaveform,
  buildPhasePortrait,
  buildPolarWaveform,
  type WaveformFrame,
} from '../src/proto/circular-waveform';

const SAMPLE_RATE = 48_000;
const SAMPLE_COUNT = 4_096;
const WINDOW_SECONDS = SAMPLE_COUNT / SAMPLE_RATE;

function makeSignal(
  frequencyAt: (timeSeconds: number) => number,
  shape: (phase: number, timeSeconds: number) => number = (phase) => Math.sin(phase),
): Float32Array {
  const samples = new Float32Array(SAMPLE_COUNT);
  let phase = 0;
  for (let index = 0; index < samples.length; index += 1) {
    const time = index / SAMPLE_RATE;
    if (index > 0) phase += (Math.PI * 2 * frequencyAt(time)) / SAMPLE_RATE;
    samples[index] = shape(phase, time);
  }
  return samples;
}

function frame(samples: ArrayLike<number>): WaveformFrame {
  return { samples, sampleRateHz: SAMPLE_RATE };
}

function seededNoise(count: number, amplitude: number): Float32Array {
  let state = 0x12345678;
  const samples = new Float32Array(count);
  for (let index = 0; index < count; index += 1) {
    state = (1664525 * state + 1013904223) >>> 0;
    const uniform = state / 0x1_0000_0000;
    samples[index] = (uniform * 2 - 1) * amplitude;
  }
  return samples;
}

function radiusSpread(points: Array<{ x: number; y: number }>): number {
  const radii = points.map((point) => Math.hypot(point.x, point.y));
  const mean = radii.reduce((sum, value) => sum + value, 0) / radii.length;
  const variance = radii.reduce((sum, value) => sum + (value - mean) ** 2, 0) / radii.length;
  return Math.sqrt(variance);
}

describe('raw PCM circular waveform geometries', () => {
  it('draws a stable 440 Hz sine as a time-ordered polar waveform without an f0 input', () => {
    const samples = makeSignal(() => 440);
    const geometry = buildPolarWaveform(frame(samples));

    expect(geometry.points.length).toBe(768);
    expect(geometry.metrics.windowDurationMs).toBeCloseTo(WINDOW_SECONDS * 1000, 4);
    expect(geometry.metrics.rms).toBeCloseTo(Math.SQRT1_2, 2);
    expect(geometry.metrics.isSilent).toBe(false);
    expect(geometry.points[0]!.angleRad).toBeCloseTo(-Math.PI / 2, 8);
    expect(geometry.points[1]!.angleRad - geometry.points[0]!.angleRad)
      .toBeCloseTo((Math.PI * 2) / 768, 8);
    expect(geometry.normalizationPeak).toBeGreaterThan(0.99);
  });

  it('keeps the phase-locked template stable at exactly 440 Hz', () => {
    const samples = makeSignal(() => 440);
    const geometry = buildPhaseLockedWaveform(frame(samples), 440);

    expect(geometry.status).toBe('ok');
    expect(geometry.points).toHaveLength(256);
    expect(geometry.cyclesInWindow).toBeGreaterThan(30);
    expect(geometry.phaseCoherence).toBeGreaterThan(0.98);
  });

  it('locks a note that is stably sharp by +5 cents when the supplied f0 matches it', () => {
    const sharpFive = 440 * 2 ** (5 / 1200);
    const samples = makeSignal(() => sharpFive);
    const geometry = buildPhaseLockedWaveform(frame(samples), sharpFive);

    expect(geometry.status).toBe('ok');
    expect(geometry.phaseCoherence).toBeGreaterThan(0.95);
    expect(geometry.fundamentalHz).toBeCloseTo(sharpFive, 6);
  });

  it('shows slow intonation drift as phase smear rather than inventing a fixed cycle', () => {
    const samples = makeSignal((time) => 440 * 2 ** ((20 * time / WINDOW_SECONDS) / 1200));
    const geometry = buildPhaseLockedWaveform(frame(samples), 440);

    expect(geometry.status).toBe('ok');
    expect(geometry.phaseCoherence).toBeLessThan(0.97);
  });

  it('separates shallow slow vibrato from faster, deeper vibrato in the phase-locked view', () => {
    const slow = makeSignal((time) => 440 * 2 ** ((20 * Math.sin(2 * Math.PI * 4 * time)) / 1200));
    const fast = makeSignal((time) => 440 * 2 ** ((50 * Math.sin(2 * Math.PI * 7 * time)) / 1200));
    const slowGeometry = buildPhaseLockedWaveform(frame(slow), 440);
    const fastGeometry = buildPhaseLockedWaveform(frame(fast), 440);

    expect(slowGeometry.status).toBe('ok');
    expect(fastGeometry.status).toBe('ok');
    expect(fastGeometry.phaseCoherence).toBeLessThan(slowGeometry.phaseCoherence);
  });

  it('reveals a continuous glissando as a non-repeatable single-cycle template', () => {
    const samples = makeSignal((time) => 440 + ((523.25 - 440) * time) / WINDOW_SECONDS);
    const geometry = buildPhaseLockedWaveform(frame(samples), 480);

    expect(geometry.status).toBe('ok');
    expect(geometry.phaseCoherence).toBeLessThan(0.7);
  });

  it('shows an octave jump as a mixed-window phase portrait instead of one clean circle', () => {
    const samples = makeSignal((time) => time < WINDOW_SECONDS / 2 ? 440 : 880);
    const portrait = buildPhasePortrait(frame(samples), 440);
    const locked = buildPhaseLockedWaveform(frame(samples), 440);

    expect(portrait.status).toBe('ok');
    expect(portrait.delayMs).toBeCloseTo(1000 / (4 * 440), 5);
    expect(locked.phaseCoherence).toBeLessThan(0.9);
  });

  it('keeps a short sharp attack visible and reports its real, lower RMS level', () => {
    const samples = makeSignal(
      () => 440,
      (phase, time) => Math.min(1, time / 0.012) * Math.sin(phase),
    );
    const geometry = buildPolarWaveform(frame(samples));

    expect(geometry.metrics.peak).toBeGreaterThan(0.9);
    expect(geometry.metrics.rms).toBeLessThan(Math.SQRT1_2);
    expect(geometry.points.some((point) => point.normalizedSample > 0.8)).toBe(true);
  });

  it('reports a pause or lost signal instead of drawing a false waveform', () => {
    const samples = new Float32Array(SAMPLE_COUNT);
    const raw = buildPolarWaveform(frame(samples));
    const locked = buildPhaseLockedWaveform(frame(samples), 440);
    const portrait = buildPhasePortrait(frame(samples), 440);

    expect(raw.metrics.isSilent).toBe(true);
    expect(locked.status).toBe('silent');
    expect(locked.points).toHaveLength(0);
    expect(portrait.status).toBe('silent');
    expect(portrait.points).toHaveLength(0);
  });

  it('keeps harmonics as waveform shape while the phase portrait exposes their distortion', () => {
    const sine = makeSignal(() => 440);
    const rich = makeSignal(
      () => 440,
      (phase) => Math.sin(phase) +
        0.5 * Math.sin(2 * phase + 0.3) +
        0.25 * Math.sin(3 * phase + 0.7),
    );
    const sinePortrait = buildPhasePortrait(frame(sine), 440);
    const richPortrait = buildPhasePortrait(frame(rich), 440);
    const richLocked = buildPhaseLockedWaveform(frame(rich), 440);

    expect(richLocked.status).toBe('ok');
    expect(richLocked.phaseCoherence).toBeGreaterThan(0.95);
    expect(radiusSpread(sinePortrait.points)).toBeLessThan(0.03);
    expect(radiusSpread(richPortrait.points)).toBeGreaterThan(0.15);
  });

  it('reduces phase coherence for noisy performance and marks an unstable f0 reference as absent', () => {
    const clean = makeSignal(() => 440);
    const noise = seededNoise(SAMPLE_COUNT, 0.35);
    const noisy = Float32Array.from(clean, (value, index) => 0.7 * value + noise[index]!);
    const cleanGeometry = buildPhaseLockedWaveform(frame(clean), 440);
    const noisyGeometry = buildPhaseLockedWaveform(frame(noisy), 440);
    const noReference = buildPhaseLockedWaveform(frame(noisy), null);
    const noPortraitReference = buildPhasePortrait(frame(noisy), null);
    const wrongReference = buildPhaseLockedWaveform(frame(clean), 700);
    const wrongPortrait = buildPhasePortrait(frame(clean), 700);

    expect(noisyGeometry.status).toBe('ok');
    expect(noisyGeometry.phaseCoherence).toBeLessThan(cleanGeometry.phaseCoherence);
    expect(noReference.status).toBe('missing-f0');
    expect(noPortraitReference.status).toBe('missing-f0');
    expect(wrongReference.phaseCoherence).toBeLessThan(0.5);
    expect(radiusSpread(wrongPortrait.points)).toBeGreaterThan(0.15);
  });

  it('does not claim a phase-locked waveform when the capture contains too few cycles', () => {
    const short = makeSignal(() => 55).slice(0, 512);
    const geometry = buildPhaseLockedWaveform(frame(short), 55);

    expect(geometry.status).toBe('too-few-cycles');
    expect(geometry.points).toHaveLength(0);
  });
});
