import { describe, expect, it } from 'vitest';
import {
  fillSyntheticFrame,
  findRisingZeroCrossingCycle,
  instantaneousFrequencyHz,
  phaseCyclesAt,
  phaseLockedWaveformPoints,
  phasePortraitPoints,
  polarWaveformPoints,
  normalizePeak,
  removeDcOffset,
  rootMeanSquare,
  syntheticSampleAt,
} from '../src/proto/circular-waveform';

function derivativeAt(timeSeconds: number, scenario: Parameters<typeof phaseCyclesAt>[1]): number {
  const epsilon = 1e-5;
  return (
    phaseCyclesAt(timeSeconds + epsilon, scenario) -
    phaseCyclesAt(timeSeconds - epsilon, scenario)
  ) / (2 * epsilon);
}

describe('circular waveform signal model', () => {
  it('keeps the stable reference at exactly 440 Hz', () => {
    expect(instantaneousFrequencyHz(0, 'steady')).toBe(440);
    expect(derivativeAt(1.234, 'steady')).toBeCloseTo(440, 5);
  });

  it('models a stable +5-cent note without changing its harmonic-free shape', () => {
    const frequency = instantaneousFrequencyHz(1, 'plus5');
    expect(1200 * Math.log2(frequency / 440)).toBeCloseTo(5, 8);
    expect(derivativeAt(1, 'plus5')).toBeCloseTo(frequency, 5);
  });

  it('integrates the slow drift phase consistently with its instantaneous frequency', () => {
    expect(instantaneousFrequencyHz(0, 'drift')).toBe(430);
    expect(instantaneousFrequencyHz(8, 'drift')).toBe(455);
    expect(instantaneousFrequencyHz(12, 'drift')).toBe(455);
    expect(derivativeAt(4, 'drift')).toBeCloseTo(instantaneousFrequencyHz(4, 'drift'), 4);
    expect(derivativeAt(10, 'drift')).toBeCloseTo(455, 4);
  });

  it('integrates both vibrato rates without introducing a false phase drift', () => {
    for (const scenario of ['vibratoSlow', 'vibratoFast'] as const) {
      for (const time of [0.17, 0.53, 1.21, 2.43]) {
        expect(derivativeAt(time, scenario)).toBeCloseTo(
          instantaneousFrequencyHz(time, scenario),
          3,
        );
      }
    }
  });

  it('integrates the glide ramp and holds the final pitch after three seconds', () => {
    expect(instantaneousFrequencyHz(0, 'glide')).toBe(330);
    expect(instantaneousFrequencyHz(3, 'glide')).toBe(550);
    expect(instantaneousFrequencyHz(5, 'glide')).toBe(550);
    expect(derivativeAt(1.5, 'glide')).toBeCloseTo(440, 4);
    expect(derivativeAt(4, 'glide')).toBeCloseTo(550, 4);
  });

  it('makes the octave jump phase-continuous while changing the instantaneous frequency', () => {
    expect(instantaneousFrequencyHz(1.99, 'octave')).toBe(440);
    expect(instantaneousFrequencyHz(2.01, 'octave')).toBe(880);
    expect(phaseCyclesAt(2, 'octave')).toBeCloseTo(880, 8);
    expect(derivativeAt(2.1, 'octave')).toBeCloseTo(880, 4);
  });

  it('creates a silent gap rather than a false note during the pause scenario', () => {
    expect(Math.abs(syntheticSampleAt(1.0005, 48_000, 'pause'))).toBeGreaterThan(0.1);
    expect(syntheticSampleAt(3, 48_000, 'pause')).toBe(0);
  });

  it('models a pluck with a sharp onset and exponential decay', () => {
    const onset = Math.abs(syntheticSampleAt(0.01, 48_000, 'pluck'));
    const later = Math.abs(syntheticSampleAt(0.8, 48_000, 'pluck'));
    expect(onset).toBeGreaterThan(later);
    expect(instantaneousFrequencyHz(0.8, 'pluck')).toBe(440);
  });

  it('adds harmonics without changing the modeled fundamental frequency', () => {
    expect(instantaneousFrequencyHz(0.7, 'harmonics')).toBe(440);
    const pure = syntheticSampleAt(0.013, 48_000, 'steady');
    const rich = syntheticSampleAt(0.013, 48_000, 'harmonics');
    expect(Math.abs(rich - pure)).toBeGreaterThan(0.05);
  });

  it('keeps noise deterministic within overlapping sample windows', () => {
    const first = syntheticSampleAt(0.1234, 48_000, 'noise');
    const second = syntheticSampleAt(0.1234, 48_000, 'noise');
    expect(first).toBe(second);
    expect(first).not.toBe(syntheticSampleAt(0.1234, 48_000, 'steady'));
  });
});

describe('circular waveform geometry', () => {
  it('fills and reuses a bounded PCM buffer', () => {
    const buffer = new Float32Array(2_048);
    const frame = fillSyntheticFrame(buffer, 48_000, 1, 'steady');
    expect(frame.sampleCount).toBe(2_048);
    expect(frame.startTimeSeconds).toBeCloseTo(1 - 2_047 / 48_000, 8);
    expect(rootMeanSquare(buffer)).toBeGreaterThan(0.5);
    expect(fillSyntheticFrame(buffer, 48_000, 1.1, 'steady').sampleCount).toBe(2_048);
  });

  it('maps the first polar sample to twelve o’clock and signed amplitude to radius', () => {
    const samples = new Float32Array([0.5, 0, 0, 0]);
    const points = polarWaveformPoints(samples, 10, 20, 100, 20);
    expect(points).toHaveLength(4);
    expect(points[0]!.x).toBeCloseTo(10, 8);
    expect(points[0]!.y).toBeCloseTo(-90, 8);
    expect(points[0]!.amplitude).toBe(0.5);
  });

  it('locks a single 440 Hz period and maps it to one full circle', () => {
    const samples = new Float32Array(4_096);
    fillSyntheticFrame(samples, 48_000, 1, 'steady');
    const cycle = findRisingZeroCrossingCycle(samples, 48_000, 440);
    expect(cycle).not.toBeNull();
    expect(cycle!.frequencyHz).toBeCloseTo(440, 0);
    const points = phaseLockedWaveformPoints(samples, cycle!, 0, 0, 100, 50, 128);
    expect(points).toHaveLength(128);
    expect(points[0]!.x).toBeCloseTo(0, 4);
    expect(points[0]!.y).toBeLessThan(-90);
    expect(points[64]!.y).toBeGreaterThan(90);
  });

  it('refuses to phase-lock silence and an incompatible expected frequency', () => {
    const silence = new Float32Array(2_048);
    expect(findRisingZeroCrossingCycle(silence, 48_000, 440)).toBeNull();

    const samples = new Float32Array(2_048);
    fillSyntheticFrame(samples, 48_000, 1, 'steady');
    expect(findRisingZeroCrossingCycle(samples, 48_000, 80)).toBeNull();
  });

  it('phase-locks a rich harmonic waveform to its 440 Hz fundamental', () => {
    const samples = new Float32Array(2_048);
    fillSyntheticFrame(samples, 48_000, 1, 'harmonics');
    const cycle = findRisingZeroCrossingCycle(samples, 48_000, 440);
    expect(cycle).not.toBeNull();
    expect(cycle!.frequencyHz).toBeCloseTo(440, 0);
  });

  it('reuses point objects when a caller supplies a geometry buffer', () => {
    const target: ReturnType<typeof polarWaveformPoints> = [];
    const samples = new Float32Array([0.1, 0.2, 0.3, 0.4]);
    const firstFrame = polarWaveformPoints(samples, 0, 0, 10, 5, target);
    const firstPoint = firstFrame[0];
    const firstY = firstPoint!.y;
    const secondFrame = polarWaveformPoints(samples, 0, 0, 10, 6, target);
    expect(secondFrame).toBe(firstFrame);
    expect(secondFrame[0]).toBe(firstPoint);
    expect(secondFrame[0]!.y).not.toBe(firstY);
  });

  it('forms a phase portrait from delayed sample pairs', () => {
    const samples = new Float32Array([0, 1, 0, -1, 0]);
    const points = phasePortraitPoints(samples, 1, 100, 100, 10);
    expect(points).toHaveLength(4);
    expect(points[0]!.x).toBeCloseTo(100, 8);
    expect(points[0]!.y).toBeCloseTo(90, 8);
    expect(points[1]!.x).toBeCloseTo(110, 8);
    expect(points[1]!.y).toBeCloseTo(100, 8);
  });
});


describe('live PCM conditioning', () => {
  it('removes DC offset without changing the caller-owned output buffer', () => {
    const samples = new Float32Array([0.7, 0.9, 0.7, 0.5, 0.7]);
    const output = new Float32Array(samples.length);
    const mean = removeDcOffset(samples, output);
    const outputMean = output.reduce((sum, value) => sum + value, 0) / output.length;

    expect(mean).toBeCloseTo(0.7, 6);
    expect(outputMean).toBeCloseTo(0, 6);
    expect(output[1]).toBeCloseTo(0.2, 6);
    expect(samples[1]).toBeCloseTo(0.9, 6);
  });

  it('supports in-place DC removal and rejects a mismatched output buffer', () => {
    const samples = new Float32Array([1, 2, 3]);
    const mean = removeDcOffset(samples, samples);
    expect(mean).toBe(2);
    expect(Array.from(samples)).toEqual([-1, 0, 1]);
    expect(() => removeDcOffset(samples, new Float32Array(2))).toThrow(/match/u);
  });

  it('normalises quiet and loud waveforms to the same shape while returning their raw peaks', () => {
    const shape = [0, 0.5, 1, 0.5, 0, -0.5, -1, -0.5];
    const quiet = new Float32Array(shape.map((value) => value * 0.1));
    const loud = new Float32Array(shape.map((value) => value * 0.8));
    const quietOutput = new Float32Array(shape.length);
    const loudOutput = new Float32Array(shape.length);
    const quietRmsBefore = rootMeanSquare(quiet);
    const loudRmsBefore = rootMeanSquare(loud);

    const quietPeak = normalizePeak(quiet, quietOutput);
    const loudPeak = normalizePeak(loud, loudOutput);

    expect(quietPeak).toBeCloseTo(0.1, 6);
    expect(loudPeak).toBeCloseTo(0.8, 6);
    expect(Array.from(quietOutput)).toEqual(Array.from(loudOutput));
    expect(rootMeanSquare(quietOutput)).toBeCloseTo(rootMeanSquare(loudOutput), 7);
    expect(loudRmsBefore).toBeGreaterThan(quietRmsBefore * 7);
  });

  it('keeps silence finite and unchanged during peak normalisation', () => {
    const silence = new Float32Array(16);
    const output = new Float32Array(16).fill(99);
    expect(normalizePeak(silence, output)).toBe(0);
    expect(Array.from(output)).toEqual(Array.from(silence));
    expect(Array.from(output).every(Number.isFinite)).toBe(true);
  });

  it('supports in-place peak normalisation and rejects a mismatched output buffer', () => {
    const samples = new Float32Array([0.25, -0.5, 1, -0.5]);
    const peak = normalizePeak(samples, samples);
    expect(peak).toBe(1);
    expect(Array.from(samples)).toEqual([0.25, -0.5, 1, -0.5]);
    expect(() => normalizePeak(samples, new Float32Array(2))).toThrow(/match/u);
  });
});
