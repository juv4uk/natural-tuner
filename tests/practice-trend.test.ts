import { describe, expect, it } from 'vitest';
import { summariseTrend } from '../src/core/practice-trend';
import type { MeasurementRecord } from '../src/core/measurement';

function record(index: number, centsDeviation: number, instrument = 'bansax'): MeasurementRecord {
  return {
    capturedAt: new Date(Date.UTC(2026, 11, 3, 10, index, 0)).toISOString(),
    measuredFrequencyHz: 220 * 2 ** (centsDeviation / 1200),
    centsDeviation,
    instrument,
  } as MeasurementRecord;
}

function series(cents: readonly number[], instrument = 'bansax'): MeasurementRecord[] {
  return cents.map((value, index) => record(index, value, instrument));
}

describe('Practice trend', () => {
  it('reports a drift upward between the halves of a session', () => {
    const trend = summariseTrend(series([-2, -1, 0, 1, 2, 10, 12, 11, 13, 14]));
    expect(trend.verdict).toBe('drifting-sharp');
    expect(trend.driftCents).toBeGreaterThan(5);
    expect(trend.sentence).toContain('вище');
  });

  it('names warming as the likely cause only when drifting sharp', () => {
    // A warm tube goes sharp; a flattening session has a different explanation.
    const sharp = summariseTrend(series([0, 0, 0, 0, 0, 12, 12, 12, 12, 12]));
    const flat = summariseTrend(series([12, 12, 12, 12, 12, 0, 0, 0, 0, 0]));
    expect(sharp.sentence).toContain('нагрів');
    expect(flat.sentence).not.toContain('нагрів');
    expect(flat.verdict).toBe('drifting-flat');
  });

  it('calls a small difference noise instead of a trend', () => {
    const trend = summariseTrend(series([0, 1, -1, 0, 1, 2, 1, 2, 0, 1]));
    expect(trend.verdict).toBe('stable');
    expect(trend.sentence).toContain('у межах похибки');
  });

  it('refuses to trend on too few records', () => {
    const trend = summariseTrend(series([0, 1, 2, 3]));
    expect(trend.verdict).toBe('not-enough-data');
    expect(trend.sentence).toContain('Замало записів');
  });

  it('does not mix instruments, because that describes neither', () => {
    const mixed = [...series([0, 0, 0, 0, 0], 'bansax'), ...series([20, 20, 20, 20, 20], 'flute')];
    const onlyBansax = summariseTrend(mixed, { instrument: 'bansax' });
    expect(onlyBansax.sampleCount).toBe(5);
    expect(onlyBansax.verdict).toBe('not-enough-data');
  });

  it('orders records by time rather than trusting the array', () => {
    // Timestamps say 0 → 12, but the array is handed over in the opposite order.
    // Reversing an already-built series would not test this: it would move the
    // timestamps with the values and prove nothing.
    const chronological = series([0, 0, 0, 0, 0, 12, 12, 12, 12, 12]);
    const trend = summariseTrend([...chronological].reverse());
    expect(trend.verdict).toBe('drifting-sharp');
  });

  it('reports the span so a drift can be read as a rate', () => {
    const trend = summariseTrend(series([0, 0, 0, 0, 0, 10, 10, 10, 10, 10]));
    expect(trend.spanMinutes).toBeCloseTo(9, 0);
    expect(trend.sentence).toContain('хв');
  });
});
