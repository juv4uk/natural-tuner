export const BANSAX_LAB_SCHEMA_VERSION = 1 as const;
export const BANSAX_LAB_STORAGE_KEY = 'natural-tuner.bansax-lab.v1';
export const BANSAX_REPEAT_TARGET = 3;

export const BANSAX_MODES = ['low', 'middle', 'high'] as const;
export type BansaxMode = (typeof BANSAX_MODES)[number];

export const BANSAX_FACTORS = [
  'baseline',
  'air-pressure',
  'embouchure',
  'jaw',
  'reed',
  'adapter-position',
  'geometry',
  'other',
] as const;
export type BansaxFactor = (typeof BANSAX_FACTORS)[number];

export type ReedMoisture = 'unknown' | 'dry' | 'soaked';
export type JointStatus = 'unknown' | 'sealed' | 'leak';
export type HoleState = 'none' | 'pilot' | 'multiple';

export interface BansaxGeometry {
  /** Straight body from open rim to the adapter joint, in millimetres. */
  straightBodyLengthMm: number | null;
  /** Adapter centreline length, not its outside projection, in millimetres. */
  adapterCenterlineLengthMm: number | null;
  adapterBendDegrees: number | null;
  mouthpieceInsertionDepthMm: number | null;
  boreDiameterMm: number | null;
  wallThicknessMm: number | null;
  jointStatus: JointStatus;
  holeState: HoleState;
  notes: string;
}

export interface BansaxReed {
  makeModel: string;
  strength: string;
  moisture: ReedMoisture;
  soakMinutes: number | null;
  mouthpiecePositionNotes: string;
}

export interface BansaxEnvironment {
  temperatureC: number | null;
  humidityPercent: number | null;
}

export interface BansaxFftPeak {
  frequencyHz: number;
  /** Relative FFT level; null when the spectrum view did not expose dB. */
  levelDb: number | null;
}

/** Actual browser/device conditions used to produce a microphone-derived trial. */
export type BansaxCaptureStabilityStatus =
  | 'insufficient'
  | 'stable'
  | 'octave-flip'
  | 'multimodal'
  | 'wide-spread';

export interface BansaxCaptureEstimatorStability {
  status: BansaxCaptureStabilityStatus;
  madCents: number | null;
  percentileSpreadCents: number | null;
  outlierFrameCount: number;
  largestGapCents: number | null;
}

export interface BansaxCaptureMetadata {
  /** AudioContext rate used by the estimators and FFT. */
  analysisSampleRateHz: number;
  /** Input track rate, when exposed by MediaTrackSettings. */
  inputSampleRateHz: number | null;
  windowSizeSamples: number;
  requestedDurationMs: number;
  actualDurationMs: number;
  totalFrameCount: number;
  validFrameCount: number;
  yinFrameCount: number;
  mpmFrameCount: number;
  autocorrelationFrameCount: number;
  /** Per-estimator stability; null means a legacy archive predates this analysis. */
  yinStability: BansaxCaptureEstimatorStability | null;
  mpmStability: BansaxCaptureEstimatorStability | null;
  autocorrelationStability: BansaxCaptureEstimatorStability | null;
  /** Actual track settings; null means the browser did not expose the value. */
  echoCancellation: boolean | null;
  noiseSuppression: boolean | null;
  autoGainControl: boolean | null;
}

export interface BansaxTrial {
  id: string;
  mode: BansaxMode;
  /** Change only one factor at a time; baseline is the reference condition. */
  factor: BansaxFactor;
  factorValue: string;
  /** Repetition number within the selected mode + factor group. */
  repeatIndex: number;
  capturedAt: string;
  /** Operator-selected fundamental after reviewing the spectrum. */
  fundamentalHz: number | null;
  yinHz: number | null;
  mpmHz: number | null;
  autocorrelationHz: number | null;
  fftPeaks: BansaxFftPeak[];
  /** Null for manually entered trials and legacy records without provenance. */
  captureMetadata: BansaxCaptureMetadata | null;
  embouchureNotes: string;
}

export interface BansaxSession {
  schemaVersion: typeof BANSAX_LAB_SCHEMA_VERSION;
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  geometry: BansaxGeometry;
  reed: BansaxReed;
  environment: BansaxEnvironment;
  generalNotes: string;
  trials: BansaxTrial[];
}

export interface BansaxLabArchive {
  schemaVersion: typeof BANSAX_LAB_SCHEMA_VERSION;
  activeSessionId: string;
  sessions: BansaxSession[];
}

export interface BansaxModeSummary {
  mode: BansaxMode;
  factor: BansaxFactor;
  factorValue: string;
  repeatCount: number;
  complete: boolean;
  medianHz: number | null;
  meanHz: number | null;
  minHz: number | null;
  maxHz: number | null;
  sampleStdDevHz: number | null;
  repeatSpreadCents: number | null;
  medianEstimatorSpreadCents: number | null;
}

const MODE_LABELS: Record<BansaxMode, string> = {
  low: 'Нижній режим',
  middle: 'Середній режим',
  high: 'Верхній режим',
};

const FACTOR_LABELS: Record<BansaxFactor, string> = {
  baseline: 'Базовий стан',
  'air-pressure': 'Тиск повітря',
  embouchure: 'Амбушур',
  jaw: 'Положення щелепи',
  reed: 'Тростина',
  'adapter-position': 'Посадка мундштука / перехідника',
  geometry: 'Зміна геометрії',
  other: 'Інше',
};

function finiteNumber(value: unknown, label: string, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
    throw new RangeError(`${label}: значення має бути числом у межах ${min}…${max}.`);
  }
  return value;
}

function nullableNumber(value: unknown, label: string, min: number, max: number): number | null {
  if (value === null || value === undefined || value === '') return null;
  return finiteNumber(value, label, min, max);
}

function nullableBoolean(value: unknown, label: string): boolean | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'boolean') throw new TypeError(`${label}: очікується true, false або null.`);
  return value;
}

function integerCount(value: unknown, label: string, max: number, min = 0): number {
  const count = finiteNumber(value, label, min, max);
  if (!Number.isInteger(count)) throw new RangeError(`${label}: очікується ціле число.`);
  return count;
}

function validateCaptureStability(
  value: unknown,
  label: string,
  totalFrameCount: number,
): BansaxCaptureEstimatorStability | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'object') throw new TypeError(`${label}: очікується об’єкт стабільності.`);
  const raw = value as Record<string, unknown>;
  return {
    status: enumValue(
      raw.status,
      ['insufficient', 'stable', 'octave-flip', 'multimodal', 'wide-spread'] as const,
      `${label}, стан`,
    ),
    madCents: nullableNumber(raw.madCents, `${label}, MAD`, 0, 20_000),
    percentileSpreadCents: nullableNumber(raw.percentileSpreadCents, `${label}, P05–P95`, 0, 20_000),
    outlierFrameCount: integerCount(raw.outlierFrameCount, `${label}, ізольовані кадри`, totalFrameCount),
    largestGapCents: nullableNumber(raw.largestGapCents, `${label}, найбільший розрив`, 0, 20_000),
  };
}

function validateCaptureMetadata(value: unknown): BansaxCaptureMetadata | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'object') throw new TypeError('Метадані захоплення мають бути об’єктом.');

  const raw = value as Record<string, unknown>;
  const totalFrameCount = integerCount(raw.totalFrameCount, 'Усього кадрів', 100, 1);
  const validFrameCount = integerCount(raw.validFrameCount, 'Придатних кадрів', totalFrameCount);
  const yinFrameCount = integerCount(raw.yinFrameCount, 'Кадрів YIN', totalFrameCount);
  const mpmFrameCount = integerCount(raw.mpmFrameCount, 'Кадрів MPM', totalFrameCount);
  const autocorrelationFrameCount = integerCount(
    raw.autocorrelationFrameCount,
    'Кадрів автокореляції',
    totalFrameCount,
  );

  return {
    analysisSampleRateHz: finiteNumber(raw.analysisSampleRateHz, 'Частота дискретизації аналізу', 8_000, 384_000),
    inputSampleRateHz: nullableNumber(raw.inputSampleRateHz, 'Частота дискретизації входу', 8_000, 384_000),
    windowSizeSamples: integerCount(raw.windowSizeSamples, 'Розмір FFT-вікна', 32_768, 32),
    requestedDurationMs: finiteNumber(raw.requestedDurationMs, 'Запитана тривалість захоплення', 1, 30_000),
    actualDurationMs: finiteNumber(raw.actualDurationMs, 'Фактична тривалість захоплення', 1, 30_000),
    totalFrameCount,
    validFrameCount,
    yinFrameCount,
    mpmFrameCount,
    autocorrelationFrameCount,
    yinStability: validateCaptureStability(raw.yinStability, 'YIN', totalFrameCount),
    mpmStability: validateCaptureStability(raw.mpmStability, 'MPM', totalFrameCount),
    autocorrelationStability: validateCaptureStability(
      raw.autocorrelationStability,
      'Автокореляція',
      totalFrameCount,
    ),
    echoCancellation: nullableBoolean(raw.echoCancellation, 'Echo cancellation'),
    noiseSuppression: nullableBoolean(raw.noiseSuppression, 'Noise suppression'),
    autoGainControl: nullableBoolean(raw.autoGainControl, 'Auto gain control'),
  };
}

function stringValue(value: unknown, label: string, maxLength = 2_000): string {
  if (typeof value !== 'string' || value.length > maxLength) {
    throw new TypeError(`${label}: очікується текст до ${maxLength} символів.`);
  }
  return value.trim();
}

function enumValue<T extends readonly string[]>(
  value: unknown,
  options: T,
  label: string,
): T[number] {
  if (typeof value !== 'string' || !options.includes(value)) {
    throw new TypeError(`${label}: невідоме значення.`);
  }
  return value as T[number];
}

function timestampValue(value: unknown, label: string): string {
  if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))) {
    throw new TypeError(`${label}: очікується коректна дата й час ISO 8601.`);
  }
  return new Date(value).toISOString();
}

function createId(now: string): string {
  const random = Math.floor(Math.random() * 0x1_0000_0000).toString(16).padStart(8, '0');
  return `bansax-${Date.parse(now).toString(36)}-${random}`;
}

export function modeLabel(mode: BansaxMode): string {
  return MODE_LABELS[mode];
}

export function factorLabel(factor: BansaxFactor): string {
  return FACTOR_LABELS[factor];
}

export function createBansaxSession(options: {
  now?: string;
  id?: string;
  title?: string;
} = {}): BansaxSession {
  const now = timestampValue(options.now ?? new Date().toISOString(), 'Час створення');
  return {
    schemaVersion: BANSAX_LAB_SCHEMA_VERSION,
    id: options.id ?? createId(now),
    title: options.title ?? 'Бансакс · нульова конфігурація',
    createdAt: now,
    updatedAt: now,
    geometry: {
      straightBodyLengthMm: null,
      adapterCenterlineLengthMm: null,
      adapterBendDegrees: null,
      mouthpieceInsertionDepthMm: null,
      boreDiameterMm: null,
      wallThicknessMm: null,
      jointStatus: 'unknown',
      holeState: 'none',
      notes: '',
    },
    reed: {
      makeModel: '',
      strength: '',
      moisture: 'unknown',
      soakMinutes: null,
      mouthpiecePositionNotes: '',
    },
    environment: {
      temperatureC: null,
      humidityPercent: null,
    },
    generalNotes: '',
    trials: [],
  };
}

export function createBansaxLabArchive(
  session = createBansaxSession(),
): BansaxLabArchive {
  return {
    schemaVersion: BANSAX_LAB_SCHEMA_VERSION,
    activeSessionId: session.id,
    sessions: [session],
  };
}

export function validateBansaxTrial(value: unknown): BansaxTrial {
  if (!value || typeof value !== 'object') throw new TypeError('Повтор має бути об’єктом.');
  const trial = value as Record<string, unknown>;
  const mode = enumValue(trial.mode, BANSAX_MODES, 'Режим');
  const factor = enumValue(trial.factor, BANSAX_FACTORS, 'Змінений фактор');
  const repeatIndex = finiteNumber(trial.repeatIndex, 'Номер повтору', 1, 20);
  if (!Number.isInteger(repeatIndex)) throw new RangeError('Номер повтору має бути цілим числом.');

  const fundamentalHz = nullableNumber(trial.fundamentalHz, 'Обрана основна частота', 20, 5_000);
  const yinHz = nullableNumber(trial.yinHz, 'YIN', 20, 5_000);
  const mpmHz = nullableNumber(trial.mpmHz, 'MPM', 20, 5_000);
  const autocorrelationHz = nullableNumber(trial.autocorrelationHz, 'Автокореляція', 20, 5_000);
  if ([fundamentalHz, yinHz, mpmHz, autocorrelationHz].every((entry) => entry === null)) {
    throw new RangeError('Потрібна хоча б одна частота: основна, YIN, MPM або автокореляція.');
  }

  if (!Array.isArray(trial.fftPeaks) || trial.fftPeaks.length > 32) {
    throw new TypeError('FFT-піків має бути від 0 до 32.');
  }
  const fftPeaks = trial.fftPeaks.map((rawPeak, index): BansaxFftPeak => {
    if (!rawPeak || typeof rawPeak !== 'object') throw new TypeError(`FFT-пік ${index + 1}: неправильний запис.`);
    const peak = rawPeak as Record<string, unknown>;
    return {
      frequencyHz: finiteNumber(peak.frequencyHz, `FFT-пік ${index + 1}, Гц`, 1, 20_000),
      levelDb: nullableNumber(peak.levelDb, `FFT-пік ${index + 1}, дБ`, -160, 24),
    };
  });
  const captureMetadata = validateCaptureMetadata(trial.captureMetadata);

  return {
    id: stringValue(trial.id, 'ID повтору', 120),
    mode,
    factor,
    factorValue: stringValue(trial.factorValue ?? '', 'Значення фактора', 500),
    repeatIndex,
    capturedAt: timestampValue(trial.capturedAt, 'Час повтору'),
    fundamentalHz,
    yinHz,
    mpmHz,
    autocorrelationHz,
    fftPeaks,
    captureMetadata,
    embouchureNotes: stringValue(trial.embouchureNotes ?? '', 'Примітки до виконання', 2_000),
  };
}

export function validateBansaxSession(value: unknown): BansaxSession {
  if (!value || typeof value !== 'object') throw new TypeError('Сесія має бути об’єктом.');
  const session = value as Record<string, unknown>;
  if (session.schemaVersion !== BANSAX_LAB_SCHEMA_VERSION) {
    throw new TypeError('Непідтримувана версія формату сесії Бансакса.');
  }
  if (!Array.isArray(session.trials) || session.trials.length > 500) {
    throw new RangeError('Сесія може містити не більше 500 повторів.');
  }

  const geometryRaw = session.geometry as Record<string, unknown>;
  const reedRaw = session.reed as Record<string, unknown>;
  const environmentRaw = session.environment as Record<string, unknown>;
  if (!geometryRaw || !reedRaw || !environmentRaw) throw new TypeError('У сесії бракує геометрії, тростини або умов.');

  const geometry: BansaxGeometry = {
    straightBodyLengthMm: nullableNumber(geometryRaw.straightBodyLengthMm, 'Пряма частина, мм', 50, 1_500),
    adapterCenterlineLengthMm: nullableNumber(geometryRaw.adapterCenterlineLengthMm, 'Перехідник по осі, мм', 0, 1_000),
    adapterBendDegrees: nullableNumber(geometryRaw.adapterBendDegrees, 'Кут перехідника, °', 0, 180),
    mouthpieceInsertionDepthMm: nullableNumber(geometryRaw.mouthpieceInsertionDepthMm, 'Посадка мундштука, мм', 0, 150),
    boreDiameterMm: nullableNumber(geometryRaw.boreDiameterMm, 'Внутрішній діаметр каналу, мм', 2, 100),
    wallThicknessMm: nullableNumber(geometryRaw.wallThicknessMm, 'Стінка, мм', 0.1, 30),
    jointStatus: enumValue(geometryRaw.jointStatus, ['unknown', 'sealed', 'leak'] as const, 'Герметичність стиків'),
    holeState: enumValue(geometryRaw.holeState, ['none', 'pilot', 'multiple'] as const, 'Стан отворів'),
    notes: stringValue(geometryRaw.notes ?? '', 'Примітки геометрії'),
  };

  const reed: BansaxReed = {
    makeModel: stringValue(reedRaw.makeModel ?? '', 'Маркування тростини', 250),
    strength: stringValue(reedRaw.strength ?? '', 'Міцність тростини', 100),
    moisture: enumValue(reedRaw.moisture, ['unknown', 'dry', 'soaked'] as const, 'Стан тростини'),
    soakMinutes: nullableNumber(reedRaw.soakMinutes, 'Час зволоження, хв', 0, 240),
    mouthpiecePositionNotes: stringValue(reedRaw.mouthpiecePositionNotes ?? '', 'Положення мундштука'),
  };

  const environment: BansaxEnvironment = {
    temperatureC: nullableNumber(environmentRaw.temperatureC, 'Температура, °C', -50, 70),
    humidityPercent: nullableNumber(environmentRaw.humidityPercent, 'Вологість, %', 0, 100),
  };

  const trials = session.trials.map(validateBansaxTrial);
  const unique = new Set<string>();
  const uniqueIds = new Set<string>();
  for (const trial of trials) {
    const key = `${trial.mode}|${trial.factor}|${trial.factorValue.toLocaleLowerCase()}|${trial.repeatIndex}`;
    if (unique.has(key)) throw new TypeError('У межах режиму й фактора номер повтору вже використаний.');
    if (uniqueIds.has(trial.id)) throw new TypeError('Сесія містить дублікати ID повторів.');
    unique.add(key);
    uniqueIds.add(trial.id);
  }

  return {
    schemaVersion: BANSAX_LAB_SCHEMA_VERSION,
    id: stringValue(session.id, 'ID сесії', 120),
    title: stringValue(session.title, 'Назва сесії', 250),
    createdAt: timestampValue(session.createdAt, 'Час створення'),
    updatedAt: timestampValue(session.updatedAt, 'Час оновлення'),
    geometry,
    reed,
    environment,
    generalNotes: stringValue(session.generalNotes ?? '', 'Загальні примітки'),
    trials,
  };
}

export function addBansaxTrial(session: BansaxSession, value: unknown, now = new Date().toISOString()): BansaxSession {
  const trial = validateBansaxTrial(value);
  const key = `${trial.mode}|${trial.factor}|${trial.factorValue.toLocaleLowerCase()}|${trial.repeatIndex}`;
  const duplicate = session.trials.some((existing) =>
    `${existing.mode}|${existing.factor}|${existing.factorValue.toLocaleLowerCase()}|${existing.repeatIndex}` === key,
  );
  if (duplicate) throw new TypeError('Цей номер повтору вже є для вибраного режиму й фактора.');
  return validateBansaxSession({
    ...session,
    updatedAt: timestampValue(now, 'Час оновлення'),
    trials: [...session.trials, trial],
  });
}

export function removeBansaxTrial(session: BansaxSession, trialId: string, now = new Date().toISOString()): BansaxSession {
  return validateBansaxSession({
    ...session,
    updatedAt: timestampValue(now, 'Час оновлення'),
    trials: session.trials.filter((trial) => trial.id !== trialId),
  });
}

export function updateBansaxSession(
  session: BansaxSession,
  patch: Partial<Pick<BansaxSession, 'title' | 'geometry' | 'reed' | 'environment' | 'generalNotes'>>,
  now = new Date().toISOString(),
): BansaxSession {
  return validateBansaxSession({
    ...session,
    ...patch,
    updatedAt: timestampValue(now, 'Час оновлення'),
  });
}

export function upsertBansaxSession(
  archive: BansaxLabArchive,
  session: BansaxSession,
): BansaxLabArchive {
  const validated = validateBansaxSession(session);
  const alreadyExists = archive.sessions.some((entry) => entry.id === validated.id);
  const sessions = archive.sessions.filter((entry) => entry.id !== validated.id);
  if (!alreadyExists && sessions.length >= 50) {
    throw new RangeError('Архів уже містить 50 сесій. Експортуй JSON перед створенням нової, щоб не втратити дані.');
  }
  sessions.push(validated);
  return {
    schemaVersion: BANSAX_LAB_SCHEMA_VERSION,
    activeSessionId: validated.id,
    sessions,
  };
}

export function removeBansaxSession(
  archive: BansaxLabArchive,
  sessionId: string,
): BansaxLabArchive {
  const validated = validateBansaxLabArchive(archive);
  const sessions = validated.sessions.filter((session) => session.id !== sessionId);
  if (sessions.length === validated.sessions.length) {
    throw new RangeError('Сесію Бансакса не знайдено.');
  }
  if (sessions.length === 0) {
    throw new RangeError('Не можна видалити останню сесію. Створи нову лише після експорту архіву.');
  }
  const activeSessionId = validated.activeSessionId === sessionId
    ? sessions[sessions.length - 1]!.id
    : validated.activeSessionId;
  return validateBansaxLabArchive({
    schemaVersion: BANSAX_LAB_SCHEMA_VERSION,
    activeSessionId,
    sessions,
  });
}

export function setActiveBansaxSession(archive: BansaxLabArchive, sessionId: string): BansaxLabArchive {
  if (!archive.sessions.some((session) => session.id === sessionId)) {
    throw new RangeError('Сесію Бансакса не знайдено.');
  }
  return { ...archive, activeSessionId: sessionId };
}

export function validateBansaxLabArchive(value: unknown): BansaxLabArchive {
  if (!value || typeof value !== 'object') throw new TypeError('Архів Бансакса має бути об’єктом.');
  const raw = value as Record<string, unknown>;
  if (raw.schemaVersion !== BANSAX_LAB_SCHEMA_VERSION || !Array.isArray(raw.sessions)) {
    throw new TypeError('Непідтримуваний формат архіву Бансакса.');
  }
  if (raw.sessions.length < 1 || raw.sessions.length > 50) {
    throw new RangeError('Архів має містити від 1 до 50 сесій.');
  }
  const sessions = raw.sessions.map(validateBansaxSession);
  const activeSessionId = stringValue(raw.activeSessionId, 'ID активної сесії', 120);
  if (!sessions.some((session) => session.id === activeSessionId)) {
    throw new TypeError('Активна сесія відсутня в архіві.');
  }
  const uniqueIds = new Set(sessions.map((session) => session.id));
  if (uniqueIds.size !== sessions.length) throw new TypeError('Архів містить дублікати ID сесій.');
  return { schemaVersion: BANSAX_LAB_SCHEMA_VERSION, activeSessionId, sessions };
}

export function parseBansaxLabArchive(json: string): BansaxLabArchive {
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch {
    throw new SyntaxError('Файл сесії Бансакса не є коректним JSON.');
  }
  return validateBansaxLabArchive(value);
}

export function serializeBansaxLabArchive(archive: BansaxLabArchive): string {
  return JSON.stringify(validateBansaxLabArchive(archive), null, 2) + '\n';
}

export function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[middle - 1]! + sorted[middle]!) / 2
    : sorted[middle]!;
}

function estimatorValues(trial: BansaxTrial): number[] {
  return [trial.yinHz, trial.mpmHz, trial.autocorrelationHz]
    .filter((value): value is number => value !== null);
}

export function estimatorSpreadCents(trial: BansaxTrial): number | null {
  const values = estimatorValues(trial);
  if (values.length < 2) return null;
  return 1200 * Math.log2(Math.max(...values) / Math.min(...values));
}

export function estimatorConsensusHz(trial: BansaxTrial): number | null {
  const values = estimatorValues(trial);
  return values.length < 2 ? null : median(values);
}

export function trialFrequencyHz(trial: BansaxTrial): number | null {
  return trial.fundamentalHz ?? estimatorConsensusHz(trial);
}

function sampleStdDev(values: readonly number[], mean: number): number | null {
  if (values.length < 2) return null;
  const sumSquares = values.reduce((sum, value) => sum + (value - mean) ** 2, 0);
  return Math.sqrt(sumSquares / (values.length - 1));
}

export function summarizeBansaxTrials(trials: readonly BansaxTrial[]): BansaxModeSummary[] {
  const groups = new Map<string, BansaxTrial[]>();
  for (const trial of trials) {
    const key = `${trial.mode}|${trial.factor}|${trial.factorValue.toLocaleLowerCase()}`;
    const group = groups.get(key) ?? [];
    group.push(trial);
    groups.set(key, group);
  }

  return [...groups.values()].map((group) => {
    const first = group[0]!;
    const frequencies = group
      .map(trialFrequencyHz)
      .filter((value): value is number => value !== null);
    const meanHz = frequencies.length
      ? frequencies.reduce((sum, value) => sum + value, 0) / frequencies.length
      : null;
    const minHz = frequencies.length ? Math.min(...frequencies) : null;
    const maxHz = frequencies.length ? Math.max(...frequencies) : null;
    const deviation = meanHz === null ? null : sampleStdDev(frequencies, meanHz);
    const spread = minHz !== null && maxHz !== null && minHz > 0
      ? 1200 * Math.log2(maxHz / minHz)
      : null;
    const estimatorSpreads = group
      .map(estimatorSpreadCents)
      .filter((value): value is number => value !== null);

    return {
      mode: first.mode,
      factor: first.factor,
      factorValue: first.factorValue,
      repeatCount: group.length,
      complete: group.length >= BANSAX_REPEAT_TARGET,
      medianHz: median(frequencies),
      meanHz,
      minHz,
      maxHz,
      sampleStdDevHz: deviation,
      repeatSpreadCents: spread,
      medianEstimatorSpreadCents: median(estimatorSpreads),
    };
  }).sort((a, b) =>
    BANSAX_MODES.indexOf(a.mode) - BANSAX_MODES.indexOf(b.mode) ||
    BANSAX_FACTORS.indexOf(a.factor) - BANSAX_FACTORS.indexOf(b.factor) ||
    a.factorValue.localeCompare(b.factorValue, 'uk'),
  );
}

export function parseFftPeakList(input: string): BansaxFftPeak[] {
  const trimmed = input.trim();
  if (!trimmed) return [];
  const tokens = trimmed.split(/[;\n]+/u).map((token) => token.trim()).filter(Boolean);
  if (tokens.length > 32) throw new RangeError('Можна записати не більше 32 FFT-піків.');
  return tokens.map((token, index) => {
    const [frequencyRaw, levelRaw, ...extra] = token.split(':').map((part) => part.trim());
    if (!frequencyRaw || extra.length > 0) {
      throw new TypeError(`FFT-пік ${index + 1}: формат «Гц:дБ», наприклад 177.5:-18.`);
    }
    const frequencyHz = Number(frequencyRaw.replace(',', '.'));
    const levelDb = levelRaw === undefined || levelRaw === '' ? null : Number(levelRaw.replace(',', '.'));
    return {
      frequencyHz: finiteNumber(frequencyHz, `FFT-пік ${index + 1}, Гц`, 1, 20_000),
      levelDb: nullableNumber(levelDb, `FFT-пік ${index + 1}, дБ`, -160, 24),
    };
  });
}

function csvCell(value: string | number | null): string {
  if (value === null) return '';

  // Spreadsheet applications may evaluate user-entered text as a formula.
  // Prefix formula-like strings with an apostrophe; keep numeric values numeric.
  const raw = String(value);
  const text = typeof value === 'string' && /^[\s\uFEFF]*[=+\-@]/u.test(raw)
    ? "'" + raw
    : raw;
  return /[;"\r\n]/u.test(text) ? '"' + text.replace(/"/gu, '""') + '"' : text;
}

export function bansaxSessionToCsv(session: BansaxSession): string {
  const rows: Array<Array<string | number | null>> = [[
    'session_id', 'session_title', 'session_created_at', 'session_updated_at',
    'trial_id', 'captured_at', 'mode', 'factor', 'factor_value', 'repeat',
    'fundamental_hz', 'yin_hz', 'mpm_hz', 'autocorrelation_hz',
    'estimator_median_hz', 'estimator_spread_cents', 'fft_peaks_hz_db',
    'capture_analysis_sample_rate_hz', 'capture_input_sample_rate_hz', 'capture_window_samples',
    'capture_requested_duration_ms', 'capture_actual_duration_ms', 'capture_total_frames',
    'capture_valid_frames', 'capture_yin_frames', 'capture_mpm_frames', 'capture_autocorrelation_frames',
    'capture_yin_stability', 'capture_yin_mad_cents', 'capture_yin_p05_p95_cents', 'capture_yin_outlier_frames',
    'capture_mpm_stability', 'capture_mpm_mad_cents', 'capture_mpm_p05_p95_cents', 'capture_mpm_outlier_frames',
    'capture_autocorrelation_stability', 'capture_autocorrelation_mad_cents',
    'capture_autocorrelation_p05_p95_cents', 'capture_autocorrelation_outlier_frames',
    'capture_echo_cancellation', 'capture_noise_suppression', 'capture_auto_gain_control',
    'temperature_c', 'humidity_percent',
    'reed_make_model', 'reed_strength', 'reed_moisture', 'reed_soak_minutes',
    'reed_position_notes', 'straight_body_mm', 'adapter_centerline_mm',
    'adapter_bend_deg', 'mouthpiece_insertion_mm', 'bore_diameter_mm',
    'wall_thickness_mm', 'joint_status', 'hole_state', 'geometry_notes',
    'session_notes', 'embouchure_notes',
  ]];

  for (const trial of session.trials) {
    rows.push([
      session.id, session.title, session.createdAt, session.updatedAt,
      trial.id, trial.capturedAt, MODE_LABELS[trial.mode], FACTOR_LABELS[trial.factor],
      trial.factorValue, trial.repeatIndex, trial.fundamentalHz, trial.yinHz, trial.mpmHz,
      trial.autocorrelationHz,
      estimatorConsensusHz(trial), estimatorSpreadCents(trial),
      trial.fftPeaks.map((peak) => `${peak.frequencyHz}:${peak.levelDb ?? ''}`).join(';'),
      trial.captureMetadata?.analysisSampleRateHz ?? null,
      trial.captureMetadata?.inputSampleRateHz ?? null,
      trial.captureMetadata?.windowSizeSamples ?? null,
      trial.captureMetadata?.requestedDurationMs ?? null,
      trial.captureMetadata?.actualDurationMs ?? null,
      trial.captureMetadata?.totalFrameCount ?? null,
      trial.captureMetadata?.validFrameCount ?? null,
      trial.captureMetadata?.yinFrameCount ?? null,
      trial.captureMetadata?.mpmFrameCount ?? null,
      trial.captureMetadata?.autocorrelationFrameCount ?? null,
      trial.captureMetadata?.yinStability?.status ?? null,
      trial.captureMetadata?.yinStability?.madCents ?? null,
      trial.captureMetadata?.yinStability?.percentileSpreadCents ?? null,
      trial.captureMetadata?.yinStability?.outlierFrameCount ?? null,
      trial.captureMetadata?.mpmStability?.status ?? null,
      trial.captureMetadata?.mpmStability?.madCents ?? null,
      trial.captureMetadata?.mpmStability?.percentileSpreadCents ?? null,
      trial.captureMetadata?.mpmStability?.outlierFrameCount ?? null,
      trial.captureMetadata?.autocorrelationStability?.status ?? null,
      trial.captureMetadata?.autocorrelationStability?.madCents ?? null,
      trial.captureMetadata?.autocorrelationStability?.percentileSpreadCents ?? null,
      trial.captureMetadata?.autocorrelationStability?.outlierFrameCount ?? null,
      trial.captureMetadata?.echoCancellation == null ? null : String(trial.captureMetadata.echoCancellation),
      trial.captureMetadata?.noiseSuppression == null ? null : String(trial.captureMetadata.noiseSuppression),
      trial.captureMetadata?.autoGainControl == null ? null : String(trial.captureMetadata.autoGainControl),
      session.environment.temperatureC, session.environment.humidityPercent,
      session.reed.makeModel, session.reed.strength, session.reed.moisture,
      session.reed.soakMinutes, session.reed.mouthpiecePositionNotes,
      session.geometry.straightBodyLengthMm, session.geometry.adapterCenterlineLengthMm,
      session.geometry.adapterBendDegrees, session.geometry.mouthpieceInsertionDepthMm,
      session.geometry.boreDiameterMm, session.geometry.wallThicknessMm,
      session.geometry.jointStatus, session.geometry.holeState, session.geometry.notes,
      session.generalNotes, trial.embouchureNotes,
    ]);
  }
  return rows.map((row) => row.map(csvCell).join(';')).join('\r\n') + '\r\n';
}
