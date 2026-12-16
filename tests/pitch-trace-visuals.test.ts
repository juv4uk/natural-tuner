import { describe, expect, it } from 'vitest';
import {
  appendBoundedPitchSample,
  getPitchTraceQuality,
  projectPitchTrace,
  splitPitchTraceSegments,
  type PitchTraceSample,
} from '../experiments/pitch-trace-visuals/trace-rendering';
import {
  frequencyForPitchTraceScenario,
  type PitchTraceScenario,
} from '../experiments/pitch-trace-visuals/scenarios';

const C4 = 261.6255653005986;
const A4 = 440;

function sample(timeMs: number, frequencyHz = A4, targetFrequencyHz = A4): PitchTraceSample {
  return { timeMs, frequencyHz, targetFrequencyHz };
}

function samplesForScenario(
  scenario: PitchTraceScenario,
  durationMs: number,
  intervalMs = 25,
): PitchTraceSample[] {
  const samples: PitchTraceSample[] = [];
  for (let timeMs = 0; timeMs <= durationMs; timeMs += intervalMs) {
    const frequencyHz = frequencyForPitchTraceScenario(scenario, timeMs / 1_000);
    if (frequencyHz !== null) samples.push(sample(timeMs, frequencyHz));
  }
  return samples;
}

function centsFor(scenario: PitchTraceScenario, timeSeconds: number): number {
  const frequencyHz = frequencyForPitchTraceScenario(scenario, timeSeconds);
  if (frequencyHz === null) throw new Error('No pitch estimate for scenario at requested time');
  return 1_200 * Math.log2(frequencyHz / A4);
}

function measureVibrato(scenario: PitchTraceScenario, expectedHz: number, expectedDepthCents: number): void {
  const start = 0.1;
  const end = 1.9;
  const step = 0.005;
  const values: number[] = [];
  for (let t = start; t <= end; t += step) values.push(centsFor(scenario, t));

  const depth = (Math.max(...values) - Math.min(...values)) / 2;
  let crossings = 0;
  for (let i = 1; i < values.length; i += 1) {
    if ((values[i - 1]! <= 0 && values[i]! > 0) ||
        (values[i - 1]! >= 0 && values[i]! < 0)) {
      crossings += 1;
    }
  }
  const measuredHz = crossings / 2 / (end - start);
  expect(depth).toBeCloseTo(expectedDepthCents, 0);
  expect(measuredHz).toBeCloseTo(expectedHz, 0);
}

describe('pitch trace visualisation experiments', () => {
  it('maps stable 440 Hz to one radial ray from the outer dial to its centre', () => {
    const points = projectPitchTrace(
      [sample(0), sample(2_500), sample(5_000)],
      5_000,
      C4,
    );

    expect(points.map((point) => point.radius)).toEqual([0, 70, 140]);
    expect(points[0]!.angleDeg).toBeCloseTo(270, 8);
    expect(new Set(points.map((point) => point.angleDeg)).size).toBe(1);
    const directionX = points[2]!.x - 180;
    const directionY = points[2]!.y - 180;
    for (const point of points) {
      const crossProduct = directionX * (point.y - 180) - directionY * (point.x - 180);
      expect(crossProduct).toBeCloseTo(0, 7);
    }
  });

  it('keeps stable +5 cents in tune while shifting its angle', () => {
    const frequencyHz = frequencyForPitchTraceScenario('stable-plus-5c', 0)!;
    const [point] = projectPitchTrace([sample(1_000, frequencyHz)], 1_000, C4);

    expect(point!.centsDeviation).toBeCloseTo(5, 8);
    expect(point!.quality).toBe('in-tune');
    expect(point!.angleDeg).not.toBeCloseTo(270, 4);
    expect(getPitchTraceQuality(20)).toBe('near');
    expect(getPitchTraceQuality(40)).toBe('off');
  });

  it('shows slow intonation drift as progressive frequency and angle change', () => {
    const samples = samplesForScenario('slow-drift', 3_000, 250);
    const points = projectPitchTrace(samples, 3_000, C4);

    expect(points.at(-1)!.centsDeviation).toBeCloseTo(30, 6);
    expect(points.every((point, index) =>
      index === 0 || point.frequencyHz > points[index - 1]!.frequencyHz,
    )).toBe(true);
    expect(points.every((point, index) =>
      index === 0 || point.angleDeg > points[index - 1]!.angleDeg,
    )).toBe(true);
  });

  it('distinguishes vibrato speed and depth on canonical and extra profiles', () => {
    measureVibrato('vibrato-shallow', 4.5, 12);
    measureVibrato('vibrato-wide', 6, 25);
    measureVibrato('vibrato-extra-slow', 3.5, 8);
    measureVibrato('vibrato-extra-fast', 7.1, 18);
  });

  it('renders canonical glissando as a continuous angular sweep', () => {
    const samples = samplesForScenario('glissando', 3_000);
    const points = projectPitchTrace(samples, 3_000, C4);
    const { segments, breakCount } = splitPitchTraceSegments(points);

    expect(points.length).toBeGreaterThan(100);
    expect(points[0]!.centsDeviation).toBeCloseTo(-50, 6);
    expect(points.at(-1)!.centsDeviation).toBeCloseTo(50, 6);
    expect(points.every((point, index) =>
      index === 0 || point.frequencyHz > points[index - 1]!.frequencyHz,
    )).toBe(true);
    expect(breakCount).toBe(0);
    expect(segments).toHaveLength(1);
    expect(points.at(-1)!.angleDeg).toBeGreaterThan(points[0]!.angleDeg);
  });

  it('splits an octave jump even though octave-equivalent notes share a dial angle', () => {
    const samples = samplesForScenario('octave-jump', 3_000);
    const points = projectPitchTrace(samples, 3_000, C4);
    const result = splitPitchTraceSegments(points);

    expect(points.some((point) => point.frequencyHz === 880)).toBe(true);
    expect(points.at(-1)!.angleDeg).toBeCloseTo(points.find((point) => point.frequencyHz === A4)!.angleDeg, 8);
    expect(result.breakCount).toBe(1);
    expect(result.segments.length).toBeGreaterThanOrEqual(2);
  });

  it('keeps a 150 ms attack burst short and adds no pitch estimates after it ends', () => {
    const samples = samplesForScenario('transient-attack', 1_000);
    expect(samples[0]!.timeMs).toBe(0);
    expect(samples.at(-1)!.timeMs).toBe(150);
    expect(samples).toHaveLength(7);
    expect(samples.some((item) => item.timeMs > 150)).toBe(false);
  });

  it('breaks the trail across a 500 ms pause or loss of signal', () => {
    const samples = samplesForScenario('dropout', 3_000);
    const result = splitPitchTraceSegments(projectPitchTrace(samples, 3_000, C4));

    expect(result.breakCount).toBeGreaterThanOrEqual(1);
    expect(result.segments.length).toBeGreaterThanOrEqual(2);
  });

  it('leaves pitch history radial when overtone balance changes but F0 stays fixed', () => {
    const samples = samplesForScenario('harmonic-rich-stable-f0', 3_000);
    const points = projectPitchTrace(samples, 3_000, C4);

    expect(new Set(points.map((point) => point.frequencyHz)).size).toBe(1);
    expect(new Set(points.map((point) => point.angleDeg)).size).toBe(1);
  });

  it('shows irregular noisy tracking without smoothing or inventing a correction', () => {
    const samples = samplesForScenario('noisy-tracking', 3_000);
    const points = projectPitchTrace(samples, 3_000, C4);
    const angles = points.map((point) => point.angleDeg);

    expect(new Set(points.map((point) => point.frequencyHz)).size).toBeGreaterThan(20);
    expect(Math.max(...angles) - Math.min(...angles)).toBeGreaterThan(5);
    expect(points.every((point) => Number.isFinite(point.angleDeg))).toBe(true);
  });

  it('keeps the in-memory buffer bounded by duration and maximum sample count', () => {
    const history: PitchTraceSample[] = [];
    for (let timeMs = 0; timeMs < 10_000; timeMs += 25) {
      appendBoundedPitchSample(history, sample(timeMs), 5_000, 202);
    }

    expect(history.length).toBeLessThanOrEqual(202);
    expect(history[0]!.timeMs).toBeGreaterThanOrEqual(10_000 - 5_000 - 25);
    expect(history.at(-1)!.timeMs).toBe(9_975);
  });

  it('rejects out-of-order additions and invalid geometry', () => {
    const history = [sample(100)];
    expect(() => appendBoundedPitchSample(history, sample(99), 5_000, 202)).toThrow(/increasing/u);
    expect(() => projectPitchTrace([sample(0)], 0, 0)).toThrow(/Dial origin/u);
  });
});
