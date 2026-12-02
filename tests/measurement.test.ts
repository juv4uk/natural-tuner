import { describe, expect, it } from 'vitest';
import {
  MAX_MEASUREMENT_RECORDS,
  hasMovableSa,
  measurementSaSnapshot,
  parseMeasurementRecords,
  serializeMeasurementCsv,
  serializeMeasurementRecords,
  type MeasurementRecord,
} from '../src/core/measurement';

const sample: MeasurementRecord = {
  id: '2026-12-01T19:30:00.000Z',
  capturedAt: '2026-12-01T19:30:00.000Z',
  profileId: 'c-major-5-limit',
  profileName: 'C-мажор · 5-limit JI',
  profileSource: 'Project profile',
  referenceA4Hz: 432,
  saFrequencyHz: null,
  saSource: null,
  tonicLabel: 'C4',
  targetId: 'd4-low',
  targetLabel: 'D4 · нижня',
  targetRatioNumerator: 10,
  targetRatioDenominator: 9,
  targetFrequencyHz: 288,
  measuredFrequencyHz: 287.8,
  measuredPitch12Tet: 'D4',
  centsDeviation: -1.204,
  yinPeriodicity: 0.94,
  mpmFrequencyHz: 287.9,
  autocorrelationFrequencyHz: 287.85,
  autocorrelationPeriodicity: 0.91,
  beatHz: 0.2,
  instrument: 'Тенор-саксофон',
  fingering: 'ліва рука: 1-2-3',
  mouthpiece: 'теноровий',
  reed: 'Vandoren',
  reedStrength: '2.5',
  temperatureC: 21.5,
  humidityPercent: 48,
  notes: 'стабільний тон, середній тиск',
};

describe('Sa snapshots for measurement history', () => {
  const western = {
    id: 'c-major-5-limit',
    tonicFrequencyHz: 259.2,
    saSource: 'a4-anchor' as const,
  };
  const raga = {
    id: 'raga-yaman-5lim',
    raga: {},
    tonicFrequencyHz: 259.2,
    saSource: 'manual' as const,
  };

  it('does not label a fixed Western pitch as Sa', () => {
    expect(hasMovableSa(western)).toBe(false);
    expect(measurementSaSnapshot(western)).toEqual({
      saFrequencyHz: null,
      saSource: null,
    });
    expect(measurementSaSnapshot(western, 261.6)).toEqual({
      saFrequencyHz: null,
      saSource: null,
    });
  });

  it('records a raga base with its original provenance', () => {
    expect(hasMovableSa(raga)).toBe(true);
    expect(measurementSaSnapshot(raga)).toEqual({
      saFrequencyHz: 259.2,
      saSource: 'manual',
    });
  });

  it('records confirmed instrument Sa instead of an older manual value', () => {
    expect(measurementSaSnapshot(raga, 261.63)).toEqual({
      saFrequencyHz: 261.63,
      saSource: 'measured',
    });
  });

  it('recognizes Indian 12/22-grid profiles as movable Sa bases', () => {
    const grid = {
      id: 'indian-22-shruti',
      tonicFrequencyHz: 260,
      saSource: 'a4-anchor' as const,
    };
    expect(hasMovableSa(grid)).toBe(true);
    expect(measurementSaSnapshot(grid)).toEqual({
      saFrequencyHz: 260,
      saSource: 'a4-anchor',
    });
  });

  it('rejects a non-positive captured Sa', () => {
    expect(() => measurementSaSnapshot(raga, 0)).toThrow(/positive finite/);
    expect(() => measurementSaSnapshot(raga, Number.NaN)).toThrow(/positive finite/);
  });
});

describe('measurement history and CSV export', () => {
  it('round-trips a complete measurement without losing context or rational target', () => {
    const json = serializeMeasurementRecords([sample]);
    expect(parseMeasurementRecords(json)).toEqual([sample]);
  });

  it('exports a UTF-8 BOM and stable CSV columns with escaped quotes and commas', () => {
    const csv = serializeMeasurementCsv([sample]);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain('"targetRatioNumerator","targetRatioDenominator"');
    expect(csv).toContain('"saFrequencyHz","saSource"');
    expect(csv).toContain('"D4 · нижня"');
    expect(csv).toContain('"ліва рука: 1-2-3"');
    expect(csv).toContain('"стабільний тон, середній тиск"');
  });

  it('preserves optional missing instrument conditions as empty CSV cells', () => {
    const row = {
      ...sample,
      instrument: '',
      fingering: '',
      temperatureC: null,
      humidityPercent: null,
      mpmFrequencyHz: null,
    };
    const csv = serializeMeasurementCsv([row]);
    expect(csv).toContain('""');
    expect(parseMeasurementRecords(serializeMeasurementRecords([row]))).toEqual([row]);
  });

  it('escapes spreadsheet formula prefixes in untrusted text only', () => {
    const unsafe = {
      ...sample,
      instrument: '=HYPERLINK("https://example.invalid","click")',
      notes: ' @SUM(1,2)',
      centsDeviation: -1.204,
    };
    const csv = serializeMeasurementCsv([unsafe]);
    expect(csv).toContain(`"'=HYPERLINK(""https://example.invalid"",""click"")"`);
    expect(csv).toContain(`"' @SUM(1,2)"`);
    expect(csv).toContain('"-1.204"');
  });

  it('migrates older v1 records with no Sa or autocorrelation fields', () => {
    const legacy = { ...sample } as Partial<MeasurementRecord>;
    delete legacy.saFrequencyHz;
    delete legacy.saSource;
    delete legacy.autocorrelationFrequencyHz;
    delete legacy.autocorrelationPeriodicity;
    const [restored] = parseMeasurementRecords(JSON.stringify([legacy]));
    expect(restored?.saFrequencyHz).toBeNull();
    expect(restored?.saSource).toBeNull();
    expect(restored?.autocorrelationFrequencyHz).toBeNull();
    expect(restored?.autocorrelationPeriodicity).toBeNull();
  });

  it('round-trips measured Sa and its provenance with the instrument record', () => {
    const indian = {
      ...sample,
      profileId: 'raga-yaman-5lim',
      profileName: 'Яман · 5-limit',
      saFrequencyHz: 261.63,
      saSource: 'measured' as const,
    };
    const restored = parseMeasurementRecords(serializeMeasurementRecords([indian]));
    expect(restored).toEqual([indian]);
    const csv = serializeMeasurementCsv([indian]);
    expect(csv).toContain('"261.63","measured"');
  });

  it('allows an A4-anchored Sa but requires frequency and provenance together', () => {
    const anchored = { ...sample, profileId: 'raga-yaman-5lim', saFrequencyHz: 259.2, saSource: 'a4-anchor' as const };
    expect(parseMeasurementRecords(serializeMeasurementRecords([anchored]))).toEqual([anchored]);
    expect(() => parseMeasurementRecords(JSON.stringify([{
      ...sample,
      saFrequencyHz: 259.2,
      saSource: null,
    }]))).toThrow(/provided together/);
    expect(() => parseMeasurementRecords(JSON.stringify([{
      ...sample,
      saFrequencyHz: null,
      saSource: 'manual',
    }]))).toThrow(/provided together/);
  });

  it('rejects invalid Sa frequency or unknown provenance', () => {
    expect(() => parseMeasurementRecords(JSON.stringify([{
      ...sample,
      saFrequencyHz: 0,
      saSource: 'manual',
    }]))).toThrow(/greater than zero/);
    expect(() => parseMeasurementRecords(JSON.stringify([{
      ...sample,
      saFrequencyHz: 261,
      saSource: 'guessed',
    }]))).toThrow(/known provenance/);
  });

  it('rejects invalid autocorrelation readings', () => {
    expect(() => parseMeasurementRecords(JSON.stringify([{
      ...sample,
      autocorrelationFrequencyHz: 0,
    }]))).toThrow(/greater than zero/);
    expect(() => parseMeasurementRecords(JSON.stringify([{
      ...sample,
      autocorrelationPeriodicity: 1.2,
    }]))).toThrow(/between 0 and 1/);
  });

  it('rejects non-JSON, non-array, and oversized histories', () => {
    expect(() => parseMeasurementRecords('{')).toThrow(SyntaxError);
    expect(() => parseMeasurementRecords('{}')).toThrow(/array/);
    const oversized = JSON.stringify(Array.from({ length: MAX_MEASUREMENT_RECORDS + 1 }, () => sample));
    expect(() => parseMeasurementRecords(oversized)).toThrow(/cannot exceed/);
  });

  it('rejects invalid measurements and unknown fields', () => {
    expect(() => parseMeasurementRecords(JSON.stringify([{ ...sample, measuredFrequencyHz: 0 }]))).toThrow(/greater than zero/);
    expect(() => parseMeasurementRecords(JSON.stringify([{ ...sample, yinPeriodicity: 1.4 }]))).toThrow(/between 0 and 1/);
    expect(() => parseMeasurementRecords(JSON.stringify([{ ...sample, humidityPercent: 120 }]))).toThrow(/between 0 and 100/);
    expect(() => parseMeasurementRecords(JSON.stringify([{ ...sample, secretField: 'unexpected' }]))).toThrow(/unsupported field/);
  });
});
