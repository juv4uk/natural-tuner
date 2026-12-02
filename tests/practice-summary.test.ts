import { describe, expect, it } from 'vitest';
import type { MeasurementRecord } from '../src/core/measurement';
import { practiceInstruments, serializePracticeSummaryCsv, summarisePractice } from '../src/core/practice-summary';

function record(overrides: Partial<MeasurementRecord> & { centsDeviation: number }): MeasurementRecord {
  return {
    id: overrides.id ?? `id-${Math.random().toString(36).slice(2)}`,
    capturedAt: overrides.capturedAt ?? '2026-12-03T10:00:00.000Z',
    profileId: overrides.profileId ?? 'raga-yaman-5lim',
    profileName: overrides.profileName ?? 'Раґа Яман',
    profileSource: overrides.profileSource ?? 'реконструкція',
    referenceA4Hz: overrides.referenceA4Hz ?? 432,
    tonicLabel: overrides.tonicLabel ?? 'Sa = C4',
    targetId: overrides.targetId ?? 'g4',
    targetLabel: overrides.targetLabel ?? 'Ga',
    targetRatioNumerator: overrides.targetRatioNumerator ?? 5,
    targetRatioDenominator: overrides.targetRatioDenominator ?? 4,
    targetFrequencyHz: overrides.targetFrequencyHz ?? 324,
    measuredFrequencyHz: overrides.measuredFrequencyHz ?? 325.5,
    measuredPitch12Tet: overrides.measuredPitch12Tet ?? 'E4',
    centsDeviation: overrides.centsDeviation,
    yinPeriodicity: overrides.yinPeriodicity ?? 0.9,
    mpmFrequencyHz: overrides.mpmFrequencyHz ?? null,
    autocorrelationFrequencyHz: overrides.autocorrelationFrequencyHz ?? null,
    autocorrelationPeriodicity: overrides.autocorrelationPeriodicity ?? null,
    beatHz: overrides.beatHz ?? 0,
    instrument: overrides.instrument ?? 'саксафон-бансурі',
    fingering: overrides.fingering ?? '',
    mouthpiece: overrides.mouthpiece ?? '',
    reed: overrides.reed ?? '',
    reedStrength: overrides.reedStrength ?? '',
    temperatureC: overrides.temperatureC ?? null,
    humidityPercent: overrides.humidityPercent ?? null,
    notes: overrides.notes ?? '',
  };
}

describe('practice summary', () => {
  it('says nothing until there are enough measurements to mean something', () => {
    const records = [record({ centsDeviation: 8 }), record({ centsDeviation: 9 })];
    expect(summarisePractice(records)).toEqual([]);
  });

  it('summarises a degree once the count is reached', () => {
    const records = [7, 9, 8].map((cents) => record({ centsDeviation: cents }));
    const [summary] = summarisePractice(records);
    expect(summary!.count).toBe(3);
    expect(summary!.meanCents).toBeCloseTo(8, 9);
    expect(summary!.meanAbsoluteCents).toBeCloseTo(8, 9);
  });

  it('keeps the sign, because sharp and flat are different habits', () => {
    const sharp = summarisePractice([5, 6, 7].map((cents) => record({ centsDeviation: cents })))[0]!;
    const flat = summarisePractice([-5, -6, -7].map((cents) => record({ centsDeviation: cents })))[0]!;
    expect(sharp.meanCents).toBeGreaterThan(0);
    expect(flat.meanCents).toBeLessThan(0);
    // Both are equally far off, and the honest "how far" number says so.
    expect(sharp.meanAbsoluteCents).toBeCloseTo(flat.meanAbsoluteCents, 9);
  });

  it('separates degrees by profile and by target', () => {
    const records = [
      ...[1, 2, 3].map((cents) => record({ centsDeviation: cents, targetId: 'g4' })),
      ...[4, 5, 6].map((cents) => record({ centsDeviation: cents, targetId: 'n4', targetLabel: 'Ni' })),
      ...[7, 8, 9].map((cents) =>
        record({ centsDeviation: cents, profileId: 'raga-bhairav-5lim', targetId: 'g4' })),
    ];
    const summaries = summarisePractice(records);
    expect(summaries).toHaveLength(3);
    expect(summaries.map((item) => item.label).sort()).toEqual(['Ga', 'Ga', 'Ni']);
  });

  it('puts the worst degree first', () => {
    const records = [
      ...[1, 1, 1].map((cents) => record({ centsDeviation: cents, targetId: 'a', targetLabel: 'A' })),
      ...[12, 12, 12].map((cents) => record({ centsDeviation: cents, targetId: 'b', targetLabel: 'B' })),
    ];
    const summaries = summarisePractice(records);
    expect(summaries[0]!.label).toBe('B');
  });

  it('keeps the exact ratio, not a floating-point guess', () => {
    const [summary] = summarisePractice([0, 0, 0].map((cents) => record({ centsDeviation: cents })));
    expect(summary!.ratio).toEqual({ numerator: 5, denominator: 4 });
  });

  it('can be restricted to one profile', () => {
    const records = [
      ...[0, 0, 0].map((cents) => record({ centsDeviation: cents, profileId: 'one' })),
      ...[0, 0, 0].map((cents) => record({ centsDeviation: cents, profileId: 'two' })),
    ];
    expect(summarisePractice(records, { profileId: 'two' })).toHaveLength(1);
  });

  it('honours a stricter minimum count', () => {
    const records = [1, 2, 3].map((cents) => record({ centsDeviation: cents }));
    expect(summarisePractice(records, { minimumCount: 4 })).toEqual([]);
    expect(summarisePractice(records, { minimumCount: 3 })).toHaveLength(1);
  });

  it('refuses a meaningless minimum count', () => {
    expect(() => summarisePractice([], { minimumCount: 0 })).toThrow(RangeError);
    expect(() => summarisePractice([], { minimumCount: Number.NaN })).toThrow(RangeError);
  });

  it('reports the spread, not only the centre', () => {
    const records = [-10, 0, 10].map((cents) => record({ centsDeviation: cents }));
    const [summary] = summarisePractice(records);
    expect(summary!.meanCents).toBeCloseTo(0, 9);
    expect(summary!.minCents).toBe(-10);
    expect(summary!.maxCents).toBe(10);
    expect(summary!.meanAbsoluteCents).toBeCloseTo(20 / 3, 9);
  });

  it('ignores a record whose deviation is not a number', () => {
    const records = [
      ...[1, 2, 3].map((cents) => record({ centsDeviation: cents })),
      record({ centsDeviation: Number.NaN }),
    ];
    expect(summarisePractice(records)[0]!.count).toBe(3);
  });
});

describe('practice summary by instrument', () => {
  const onTwoInstruments = [
    ...[2, 2, 2].map((cents) => record({ centsDeviation: cents, instrument: 'саксафон-бансурі' })),
    ...[9, 9, 9].map((cents) => record({ centsDeviation: cents, instrument: 'бамбукова флейта' })),
  ];

  it('lists the instruments in a history, once each', () => {
    expect(practiceInstruments(onTwoInstruments)).toEqual(['саксафон-бансурі', 'бамбукова флейта']);
  });

  it('ignores an empty instrument rather than listing a blank option', () => {
    expect(practiceInstruments([
      record({ centsDeviation: 0, instrument: '  ' }),
      record({ centsDeviation: 0, instrument: 'флейта' }),
    ])).toEqual(['флейта']);
  });

  it('does not mix two instruments into one claim', () => {
    const mixed = summarisePractice(onTwoInstruments)[0]!;
    const single = summarisePractice(onTwoInstruments, { instrument: 'бамбукова флейта' })[0]!;
    expect(mixed.count).toBe(6);
    expect(single.count).toBe(3);
    expect(single.meanCents).toBeCloseTo(9, 9);
  });

  it('returns nothing when the chosen instrument has too few measurements', () => {
    expect(summarisePractice(onTwoInstruments, { instrument: 'бамбукова флейта', minimumCount: 4 }))
      .toEqual([]);
  });
});

describe('practice summary by time window', () => {
  const now = Date.parse('2026-12-03T12:00:00.000Z');
  const daysAgo = (days: number) =>
    new Date(now - days * 86_400_000).toISOString();

  const history = [
    ...[2, 2, 2].map((cents) => record({ centsDeviation: cents, capturedAt: daysAgo(60) })),
    ...[9, 9, 9].map((cents) => record({ centsDeviation: cents, capturedAt: daysAgo(2) })),
  ];

  it('ignores an old habit when asked for the recent window', () => {
    const recent = summarisePractice(history, { sinceIso: daysAgo(7) });
    expect(recent).toHaveLength(1);
    expect(recent[0]!.count).toBe(3);
    expect(recent[0]!.meanCents).toBeCloseTo(9, 9);
  });

  it('mixes old and new when no window is given, and says so by the count', () => {
    const all = summarisePractice(history);
    expect(all).toHaveLength(1);
    expect(all[0]!.count).toBe(6);
  });

  it('returns nothing when the window contains too few measurements', () => {
    expect(summarisePractice(history, { sinceIso: daysAgo(1) })).toEqual([]);
  });

  it('includes a measurement captured exactly at the boundary', () => {
    const boundary = [1, 2, 3].map((cents) =>
      record({ centsDeviation: cents, capturedAt: '2026-12-01T00:00:00.000Z' }));
    expect(summarisePractice(boundary, { sinceIso: '2026-12-01T00:00:00.000Z' })).toHaveLength(1);
  });

  it('refuses a window that is not a date', () => {
    expect(() => summarisePractice(history, { sinceIso: 'не дата' })).toThrow(RangeError);
  });

  it('combines the window with the instrument filter', () => {
    const mixed = [
      ...[5, 5, 5].map((cents) => record({
        centsDeviation: cents, instrument: 'флейта', capturedAt: daysAgo(1) })),
      ...[7, 7, 7].map((cents) => record({
        centsDeviation: cents, instrument: 'флейта', capturedAt: daysAgo(90) })),
      ...[3, 3, 3].map((cents) => record({
        centsDeviation: cents, instrument: 'саксафон', capturedAt: daysAgo(1) })),
    ];
    const result = summarisePractice(mixed, { instrument: 'флейта', sinceIso: daysAgo(7) });
    expect(result).toHaveLength(1);
    expect(result[0]!.meanCents).toBeCloseTo(5, 9);
  });
});

describe('practice summary export', () => {
  const rows = summarisePractice([8, 9, 7].map((cents) => record({ centsDeviation: cents })));
  const plain = { instrument: null, windowDays: null, anchoredOn: null };

  it('starts with a BOM so a spreadsheet reads Cyrillic', () => {
    expect(serializePracticeSummaryCsv(rows, plain).charCodeAt(0)).toBe(0xfeff);
  });

  it('writes one header and one line per degree', () => {
    const lines = serializePracticeSummaryCsv(rows, plain).trimEnd().split('\r\n');
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain('"mean_cents"');
  });

  it('carries the provenance, because a number without it means nothing', () => {
    const csv = serializePracticeSummaryCsv(rows, {
      instrument: 'флейта', windowDays: 7, anchoredOn: '2026-12-03T12:00:00.000Z',
    });
    expect(csv).toContain('"флейта"');
    expect(csv).toContain('"7"');
    expect(csv).toContain('"2026-12-03T12:00:00.000Z"');
  });

  it('writes the ratio as the profile writes it, not as a decimal', () => {
    expect(serializePracticeSummaryCsv(rows, plain)).toContain('"5/4"');
  });

  it('does not let a degree label become a spreadsheet formula', () => {
    const hostile = [{ ...rows[0]!, label: '=HYPERLINK("http://example.invalid")' }];
    const csv = serializePracticeSummaryCsv(hostile, plain);
    expect(csv).toContain('"\'=HYPERLINK');
  });

  it('escapes a quote inside a label instead of breaking the row', () => {
    const quoted = [{ ...rows[0]!, label: 'Ga "tivra"' }];
    const csv = serializePracticeSummaryCsv(quoted, plain);
    expect(csv).toContain('"Ga ""tivra"""');
  });

  it('produces an empty but valid file when there is nothing to summarise', () => {
    const lines = serializePracticeSummaryCsv([], plain).trimEnd().split('\r\n');
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('"degree"');
  });
});

