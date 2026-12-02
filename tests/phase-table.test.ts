import { describe, expect, it } from 'vitest';
import { describePhases } from '../src/core/phase-table';
import { analyzeOrnamentTrace } from '../src/core/ornament';
import type { OrnamentPhase, PitchTracePoint } from '../src/core/ornament';

function phase(overrides: Partial<OrnamentPhase>): OrnamentPhase {
  return {
    kind: 'glide',
    startTimeMs: 0,
    endTimeMs: 100,
    durationMs: 100,
    startFrequencyHz: 200,
    endFrequencyHz: 220,
    direction: 'ascending',
    intervalCents: 168.6,
    meanRateCentsPerSecond: 1686,
    segmentIndex: 0,
    ...overrides,
  };
}

describe('Phase table', () => {
  it('describes a glide with its interval, rate and direction', () => {
    const [row] = describePhases([phase({})]);
    expect(row!.label).toBe('глісандо');
    expect(row!.interval).toBe('+168.6 ¢');
    expect(row!.rate).toBe('+1686 ¢/с');
    expect(row!.direction).toBe('вгору');
    expect(row!.duration).toBe('100 мс');
  });

  it('gives a gap no interval and no rate, because nothing was measured there', () => {
    // A zero would claim the pitch held still. It did not; nobody looked.
    const [row] = describePhases([
      phase({ kind: 'gap', intervalCents: null, meanRateCentsPerSecond: null, direction: null }),
    ]);
    expect(row!.label).toBe('пропуск');
    expect(row!.interval).toBe('—');
    expect(row!.rate).toBe('—');
    expect(row!.direction).toBe('—');
  });

  it('gives a hold a direction but no interval', () => {
    const [row] = describePhases([
      phase({ kind: 'hold', intervalCents: null, meanRateCentsPerSecond: null, direction: 'stationary' }),
    ]);
    expect(row!.label).toBe('стояння');
    expect(row!.direction).toBe('на місці');
    expect(row!.interval).toBe('—');
  });

  it('marks a descending glide with a minus sign', () => {
    const [row] = describePhases([
      phase({ direction: 'descending', intervalCents: -150, meanRateCentsPerSecond: -1500 }),
    ]);
    expect(row!.interval).toBe('-150.0 ¢');
    expect(row!.rate).toBe('-1500 ¢/с');
    expect(row!.direction).toBe('вниз');
  });

  it('switches to seconds once a phase lasts a second or more', () => {
    const [row] = describePhases([phase({ durationMs: 1500 })]);
    expect(row!.duration).toBe('1.50 с');
  });

  it('keeps the order the analysis produced, so the table matches the chart', () => {
    const points: PitchTracePoint[] = [];
    for (let index = 0; index <= 40; index += 1) {
      points.push({ timeMs: index * 20, frequencyHz: 200 + index });
    }
    const analysis = analyzeOrnamentTrace(points);
    const rows = describePhases(analysis.phases);
    expect(rows).toHaveLength(analysis.phases.length);
    rows.forEach((row, index) => {
      expect(row.phase.startTimeMs).toBe(analysis.phases[index]!.startTimeMs);
    });
  });
});
