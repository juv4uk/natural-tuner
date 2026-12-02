export interface MeasurementContext {
  instrument: string;
  fingering: string;
  mouthpiece: string;
  reed: string;
  reedStrength: string;
  temperatureC: number | null;
  humidityPercent: number | null;
  notes: string;
}

export type MeasurementSaSource = 'a4-anchor' | 'manual' | 'measured' | 'imported';

export interface MeasurementSaProfile {
  id: string;
  tonicFrequencyHz: number;
  saSource: MeasurementSaSource;
  raga?: unknown;
}

/** True only when the profile's base is a movable Hindustani Sa, not a named Western pitch. */
export function hasMovableSa(profile: Pick<MeasurementSaProfile, 'id' | 'raga'>): boolean {
  return profile.raga !== undefined || profile.id.startsWith('indian-');
}

/** Snapshot the effective Sa and its provenance alongside a measurement. */
export function measurementSaSnapshot(
  profile: MeasurementSaProfile,
  capturedSaHz: number | null = null,
): Pick<MeasurementRecord, 'saFrequencyHz' | 'saSource'> {
  if (!hasMovableSa(profile)) return { saFrequencyHz: null, saSource: null };
  if (capturedSaHz !== null && (!Number.isFinite(capturedSaHz) || capturedSaHz <= 0)) {
    throw new RangeError('Measured Sa must be a positive finite frequency.');
  }
  return {
    saFrequencyHz: capturedSaHz ?? profile.tonicFrequencyHz,
    saSource: capturedSaHz === null ? profile.saSource : 'measured',
  };
}

export interface MeasurementRecord extends MeasurementContext {
  id: string;
  capturedAt: string;
  profileId: string;
  profileName: string;
  profileSource: string;
  referenceA4Hz: number;
  /** Effective Sa at the time of measurement; null for fixed-pitch Western profiles. */
  saFrequencyHz: number | null;
  /** Provenance of the recorded Sa; null when this profile has no movable Sa. */
  saSource: MeasurementSaSource | null;
  tonicLabel: string;
  targetId: string;
  targetLabel: string;
  targetRatioNumerator: number;
  targetRatioDenominator: number;
  targetFrequencyHz: number;
  measuredFrequencyHz: number;
  measuredPitch12Tet: string;
  centsDeviation: number;
  yinPeriodicity: number;
  mpmFrequencyHz: number | null;
  autocorrelationFrequencyHz: number | null;
  autocorrelationPeriodicity: number | null;
  beatHz: number;
}

export const MEASUREMENT_STORAGE_KEY = 'natural-tuner.measurements.v1';
export const MAX_MEASUREMENT_RECORDS = 500;

const CSV_COLUMNS: readonly (keyof MeasurementRecord)[] = [
  'id',
  'capturedAt',
  'profileId',
  'profileName',
  'profileSource',
  'referenceA4Hz',
  'saFrequencyHz',
  'saSource',
  'tonicLabel',
  'targetId',
  'targetLabel',
  'targetRatioNumerator',
  'targetRatioDenominator',
  'targetFrequencyHz',
  'measuredFrequencyHz',
  'measuredPitch12Tet',
  'centsDeviation',
  'yinPeriodicity',
  'mpmFrequencyHz',
  'autocorrelationFrequencyHz',
  'autocorrelationPeriodicity',
  'beatHz',
  'instrument',
  'fingering',
  'mouthpiece',
  'reed',
  'reedStrength',
  'temperatureC',
  'humidityPercent',
  'notes',
];

const STRING_FIELDS: readonly (keyof MeasurementRecord)[] = [
  'id',
  'capturedAt',
  'profileId',
  'profileName',
  'profileSource',
  'tonicLabel',
  'targetId',
  'targetLabel',
  'measuredPitch12Tet',
  'instrument',
  'fingering',
  'mouthpiece',
  'reed',
  'reedStrength',
  'notes',
];

const NUMBER_FIELDS: readonly (keyof MeasurementRecord)[] = [
  'referenceA4Hz',
  'targetRatioNumerator',
  'targetRatioDenominator',
  'targetFrequencyHz',
  'measuredFrequencyHz',
  'centsDeviation',
  'yinPeriodicity',
  'beatHz',
];

const OPTIONAL_NUMBER_FIELDS: readonly (keyof MeasurementRecord)[] = [
  'saFrequencyHz',
  'mpmFrequencyHz',
  'autocorrelationFrequencyHz',
  'autocorrelationPeriodicity',
  'temperatureC',
  'humidityPercent',
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function assertFiniteNumber(value: unknown, label: string): asserts value is number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new TypeError(`Measurement ${label} must be a finite number.`);
  }
}

function assertOptionalNumber(value: unknown, label: string): asserts value is number | null {
  if (value !== null && (typeof value !== 'number' || !Number.isFinite(value))) {
    throw new TypeError(`Measurement ${label} must be a finite number or null.`);
  }
}

function validateMeasurement(value: unknown, index: number): MeasurementRecord {
  const label = `measurements[${index}]`;
  if (!isRecord(value)) throw new TypeError(`${label} must be an object.`);

  // Backward-compatible v1 migration: older stored records did not carry ACF fields.
  const normalized: Record<string, unknown> = {
    ...value,
    saFrequencyHz: value.saFrequencyHz ?? null,
    saSource: value.saSource ?? null,
    autocorrelationFrequencyHz: value.autocorrelationFrequencyHz ?? null,
    autocorrelationPeriodicity: value.autocorrelationPeriodicity ?? null,
  };
  const allowed = new Set<string>([
    ...STRING_FIELDS,
    ...NUMBER_FIELDS,
    ...OPTIONAL_NUMBER_FIELDS,
    'saSource',
  ]);
  const unexpected = Object.keys(normalized).filter((key) => !allowed.has(key));
  if (unexpected.length > 0) {
    throw new TypeError(`${label} contains unsupported field(s): ${unexpected.join(', ')}.`);
  }

  for (const field of STRING_FIELDS) {
    if (typeof normalized[field] !== 'string') {
      throw new TypeError(`${label}.${field} must be a string.`);
    }
  }
  for (const field of NUMBER_FIELDS) assertFiniteNumber(normalized[field], `${label}.${field}`);
  for (const field of OPTIONAL_NUMBER_FIELDS) assertOptionalNumber(normalized[field], `${label}.${field}`);
  const validSaSources: readonly MeasurementSaSource[] = ['a4-anchor', 'manual', 'measured', 'imported'];
  if (normalized.saSource !== null &&
      (typeof normalized.saSource !== 'string' ||
       !validSaSources.includes(normalized.saSource as MeasurementSaSource))) {
    throw new TypeError(`${label}.saSource must be a known provenance value or null.`);
  }
  if ((normalized.saFrequencyHz === null) !== (normalized.saSource === null)) {
    throw new TypeError(`${label}.saFrequencyHz and saSource must be provided together.`);
  }
  if (normalized.saFrequencyHz !== null && (normalized.saFrequencyHz as number) <= 0) {
    throw new RangeError(`${label}.saFrequencyHz must be greater than zero.`);
  }

  const record = normalized as unknown as MeasurementRecord;
  if (!Number.isFinite(Date.parse(record.capturedAt))) {
    throw new TypeError(`${label}.capturedAt must be an ISO-compatible date.`);
  }
  if (record.referenceA4Hz <= 0 || record.targetFrequencyHz <= 0 || record.measuredFrequencyHz <= 0) {
    throw new RangeError(`${label} frequencies must be greater than zero.`);
  }
  if (record.targetRatioNumerator <= 0 || record.targetRatioDenominator <= 0) {
    throw new RangeError(`${label} ratio terms must be greater than zero.`);
  }
  if (record.yinPeriodicity < 0 || record.yinPeriodicity > 1) {
    throw new RangeError(`${label}.yinPeriodicity must be between 0 and 1.`);
  }
  if (record.beatHz < 0) throw new RangeError(`${label}.beatHz cannot be negative.`);
  if (record.autocorrelationFrequencyHz !== null && record.autocorrelationFrequencyHz <= 0) {
    throw new RangeError(`${label}.autocorrelationFrequencyHz must be greater than zero.`);
  }
  if (record.autocorrelationPeriodicity !== null &&
      (record.autocorrelationPeriodicity < 0 || record.autocorrelationPeriodicity > 1)) {
    throw new RangeError(`${label}.autocorrelationPeriodicity must be between 0 and 1.`);
  }
  if (record.humidityPercent !== null && (record.humidityPercent < 0 || record.humidityPercent > 100)) {
    throw new RangeError(`${label}.humidityPercent must be between 0 and 100.`);
  }

  return {
    id: record.id,
    capturedAt: record.capturedAt,
    profileId: record.profileId,
    profileName: record.profileName,
    profileSource: record.profileSource,
    referenceA4Hz: record.referenceA4Hz,
    saFrequencyHz: record.saFrequencyHz,
    saSource: record.saSource,
    tonicLabel: record.tonicLabel,
    targetId: record.targetId,
    targetLabel: record.targetLabel,
    targetRatioNumerator: record.targetRatioNumerator,
    targetRatioDenominator: record.targetRatioDenominator,
    targetFrequencyHz: record.targetFrequencyHz,
    measuredFrequencyHz: record.measuredFrequencyHz,
    measuredPitch12Tet: record.measuredPitch12Tet,
    centsDeviation: record.centsDeviation,
    yinPeriodicity: record.yinPeriodicity,
    mpmFrequencyHz: record.mpmFrequencyHz,
    autocorrelationFrequencyHz: record.autocorrelationFrequencyHz,
    autocorrelationPeriodicity: record.autocorrelationPeriodicity,
    beatHz: record.beatHz,
    instrument: record.instrument,
    fingering: record.fingering,
    mouthpiece: record.mouthpiece,
    reed: record.reed,
    reedStrength: record.reedStrength,
    temperatureC: record.temperatureC,
    humidityPercent: record.humidityPercent,
    notes: record.notes,
  };
}

export function parseMeasurementRecords(json: string): MeasurementRecord[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json) as unknown;
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'unknown JSON parse error';
    throw new SyntaxError(`Invalid measurement JSON: ${detail}`);
  }
  if (!Array.isArray(parsed)) throw new TypeError('Measurement history must be a JSON array.');
  if (parsed.length > MAX_MEASUREMENT_RECORDS) {
    throw new RangeError(`Measurement history cannot exceed ${MAX_MEASUREMENT_RECORDS} records.`);
  }
  return parsed.map(validateMeasurement);
}

export function serializeMeasurementRecords(records: readonly MeasurementRecord[]): string {
  if (records.length > MAX_MEASUREMENT_RECORDS) {
    throw new RangeError(`Measurement history cannot exceed ${MAX_MEASUREMENT_RECORDS} records.`);
  }
  return JSON.stringify(records.map((record, index) => validateMeasurement(record, index)));
}

function csvCell(value: string | number | null): string {
  let text = value === null ? '' : String(value);
  if (typeof value === 'string' && /^[=+@-]/u.test(text.trimStart())) {
    text = `'${text}`;
  }
  return `"${text.replace(/"/gu, '""')}"`;
}

/** RFC-4180-style CSV with a UTF-8 BOM for reliable spreadsheet opening. */
export function serializeMeasurementCsv(records: readonly MeasurementRecord[]): string {
  const validated = records.map(validateMeasurement);
  const header = CSV_COLUMNS.map(csvCell).join(',');
  const rows = validated.map((record) =>
    CSV_COLUMNS.map((column) => csvCell(record[column] as string | number | null)).join(','),
  );
  return `\uFEFF${[header, ...rows].join('\r\n')}\r\n`;
}
