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
  it('maps a stable A4 history to one radial ray from the outer dial to its centre', () => {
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

  it('keeps a stable +5-cent note in the in-tune class while shifting its angle', () => {
    const frequencyHz = A4 * 2 ** (5 / 1_200);
    const [point] = projectPitchTrace([sample(1_000, frequencyHz)], 1_000, C4);

    expect(point!.centsDeviation).toBeCloseTo(5, 8);
    expect(point!.quality).toBe('in-tune');
    expect(point!.angleDeg).not.toBeCloseTo(270, 4);
    expect(getPitchTraceQuality(20)).toBe('near');
    expect(getPitchTraceQuality(40)).toBe('off');
  });

  it('shows slow intonation drift as a progressive frequency and angle change', () => {
    const frequencies = [0, 2, 4, 6, 8].map((time) =>
      frequencyForPitchTraceScenario('drift', time)!,
    );
    expect(frequencies.every((frequency, index) =>
      index === 0 || frequency > frequencies[index - 1]!,
    )).toBe(true);

    const points = projectPitchTrace(
      frequencies.map((frequency, index) => sample(index * 2_000, frequency)),
      8_000,
      C4,
    );
    expect(points.every((point, index) =>
      index === 0 || point.angleDeg > points[index - 1]!.angleDeg,
    )).toBe(true);
  });

  it('distinguishes slow, deep, and fast vibrato rates and depths', () => {
    measureVibrato('vibrato-slow', 4, 12);
    measureVibrato('vibrato-deep', 5.2, 32);
    measureVibrato('vibrato-fast', 7.1, 18);
  });

  it('renders a glissando as a continuous frequency and angular change', () => {
    const frequencies = [0, 1, 2, 3, 4, 5, 6].map((time) =>
      frequencyForPitchTraceScenario('glissando', time)!,
    );
    expect(frequencies[0]).toBeCloseTo(A4, 8);
    expect(frequencies.at(-1)).toBeCloseTo(493.8833012561241, 6);
    expect(frequencies.every((frequency, index) =>
      index === 0 || frequency > frequencies[index - 1]!,
    )).toBe(true);

    const points = projectPitchTrace(
      frequencies.map((frequency, index) => sample(index * 1_000, frequency)),
      6_000,
      C4,
    );
    const { segments, breakCount } = splitPitchTraceSegments(points);
    expect(breakCount).toBe(0);
    expect(segments).toHaveLength(1);
    expect(points.at(-1)!.angleDeg).toBeGreaterThan(points[0]!.angleDeg);
  });

  it('splits an octave jump even though octave-equivalent notes share a dial angle', () => {
    const points = projectPitchTrace([sample(0, A4), sample(25, 880, 880)], 25, C4);
    const result = splitPitchTraceSegments(points);

    expect(points[0]!.angleDeg).toBeCloseTo(points[1]!.angleDeg, 8);
    expect(points[0]!.octaveIndex).not.toBe(points[1]!.octaveIndex);
    expect(result.breakCount).toBe(1);
    expect(result.segments.map((segment) => segment.length)).toEqual([1, 1]);
  });

  it('does not draw estimates before a short attack becomes measurable', () => {
    expect(frequencyForPitchTraceScenario('attack', 1.0)).toBeNull();
    expect(frequencyForPitchTraceScenario('attack', 1.2)).not.toBeNull();

    const samples = samplesForScenario('attack', 2_000);
    expect(samples[0]!.timeMs).toBeGreaterThanOrEqual(1_100);
    expect(samples.some((item) => item.timeMs < 1_100)).toBe(false);
  });

  it('breaks the trail across a pause or loss of signal', () => {
    const samples = samplesForScenario('dropout', 5_000);
    const result = splitPitchTraceSegments(projectPitchTrace(samples, 5_000, C4));

    expect(result.breakCount).toBeGreaterThanOrEqual(1);
    expect(result.segments.length).toBeGreaterThanOrEqual(2);
  });

  it('leaves pitch history radial when overtone balance changes but F0 stays at 440 Hz', () => {
    const samples = samplesForScenario('harmonics', 5_000);
    const points = projectPitchTrace(samples, 5_000, C4);

    expect(new Set(points.map((point) => point.frequencyHz))).toEqual(new Set([440]));
    expect(new Set(points.map((point) => point.angleDeg)).size).toBe(1);
  });

  it('separates noisy estimates and transient octave slips instead of drawing false bridges', () => {
    const result = splitPitchTraceSegments(
      projectPitchTrace(samplesForScenario('noisy', 5_000), 5_000, C4),
    );
    expect(result.breakCount).toBeGreaterThanOrEqual(2);
    expect(result.segments.length).toBeGreaterThanOrEqual(3);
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
