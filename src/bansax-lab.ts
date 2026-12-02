import './bansax-lab.css';
import { detectPitchAutocorrelation } from './audio/autocorrelation';
import { detectPitchMpm } from './audio/mpm';
import { detectPitchYin } from './audio/yin';
import {
  averageBansaxSpectra,
  findBansaxSpectrumPeaks,
  summarizeBansaxCaptureFrames,
  type BansaxCaptureFrame,
} from './core/bansax-capture';
import { hasEnoughEvidence, rankSeriesFits } from './core/resonance-fit';
import {
  BANSAX_LAB_STORAGE_KEY,
  addBansaxTrial,
  bansaxConditionsSnapshotKey,
  bansaxSessionToCsv,
  createBansaxLabArchive,
  createBansaxSession,
  estimatorConsensusHz,
  estimatorSpreadCents,
  factorLabel,
  modeLabel,
  parseBansaxLabArchive,
  parseFftPeakList,
  removeBansaxTrial,
  removeBansaxSession,
  serializeBansaxLabArchive,
  setActiveBansaxSession,
  summarizeBansaxTrials,
  updateBansaxSession,
  upsertBansaxSession,
  type BansaxCaptureProvenance,
  type BansaxLabArchive,
  type BansaxSession,
  type BansaxTrial,
} from './core/bansax-experiment';

function byId<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error('Не знайдено елемент інтерфейсу #' + id);
  return element as T;
}

const sessionSelect = byId<HTMLSelectElement>('session-select');
const newSessionButton = byId<HTMLButtonElement>('new-session');
const deleteSessionButton = byId<HTMLButtonElement>('delete-session');
const sessionNameInput = byId<HTMLInputElement>('session-name');
const saveStatus = byId<HTMLElement>('save-status');
const exportJsonButton = byId<HTMLButtonElement>('export-json');
const exportCsvButton = byId<HTMLButtonElement>('export-csv');
const importArchiveButton = byId<HTMLButtonElement>('import-archive');
const importFileInput = byId<HTMLInputElement>('import-file');

const geometryInputs = {
  straightBodyLengthMm: byId<HTMLInputElement>('geometry-body'),
  adapterCenterlineLengthMm: byId<HTMLInputElement>('geometry-adapter'),
  adapterBendDegrees: byId<HTMLInputElement>('geometry-angle'),
  mouthpieceInsertionDepthMm: byId<HTMLInputElement>('geometry-insertion'),
  boreDiameterMm: byId<HTMLInputElement>('geometry-bore'),
  wallThicknessMm: byId<HTMLInputElement>('geometry-wall'),
  jointStatus: byId<HTMLSelectElement>('geometry-joint'),
  holeState: byId<HTMLSelectElement>('geometry-holes'),
  notes: byId<HTMLTextAreaElement>('geometry-notes'),
};

const reedInputs = {
  makeModel: byId<HTMLInputElement>('reed-model'),
  strength: byId<HTMLInputElement>('reed-strength'),
  moisture: byId<HTMLSelectElement>('reed-moisture'),
  soakMinutes: byId<HTMLInputElement>('reed-soak'),
  mouthpiecePositionNotes: byId<HTMLTextAreaElement>('reed-notes'),
};

const environmentInputs = {
  temperatureC: byId<HTMLInputElement>('environment-temp'),
  humidityPercent: byId<HTMLInputElement>('environment-humidity'),
};

const generalNotesInput = byId<HTMLTextAreaElement>('session-notes');
const trialForm = byId<HTMLFormElement>('trial-form');
const trialModeInput = byId<HTMLSelectElement>('trial-mode');
const trialFactorInput = byId<HTMLSelectElement>('trial-factor');
const trialFactorValueInput = byId<HTMLInputElement>('trial-factor-value');
const trialRepeatInput = byId<HTMLInputElement>('trial-repeat');
const trialFundamentalInput = byId<HTMLInputElement>('trial-fundamental');
const trialYinInput = byId<HTMLInputElement>('trial-yin');
const trialMpmInput = byId<HTMLInputElement>('trial-mpm');
const trialAutocorrelationInput = byId<HTMLInputElement>('trial-autocorrelation');
const trialFftInput = byId<HTMLTextAreaElement>('trial-fft');
const seriesFitLine = document.getElementById('series-fit');
const trialNotesInput = byId<HTMLTextAreaElement>('trial-notes');
const trialStatus = byId<HTMLElement>('trial-status');
const captureButton = byId<HTMLButtonElement>('capture-microphone');
const cancelCaptureButton = byId<HTMLButtonElement>('cancel-capture');
const captureStatus = byId<HTMLElement>('capture-status');
const summaryCards = byId<HTMLElement>('summary-cards');
const trialRows = byId<HTMLTableSectionElement>('trial-rows');
const trialCount = byId<HTMLElement>('trial-count');

const BANSAX_CAPTURE_DURATION_MS = 2_400;
const BANSAX_CAPTURE_INTERVAL_MS = 120;
const BANSAX_CAPTURE_MIN_HZ = 65;
const BANSAX_CAPTURE_MAX_HZ = 1_500;
let captureGeneration = 0;
let activeCaptureCleanup: (() => void) | null = null;
let pendingCaptureProvenance: BansaxCaptureProvenance | null = null;

function clearCapturedMeasurements(): void {
  pendingCaptureProvenance = null;
  trialFundamentalInput.value = '';
  trialYinInput.value = '';
  trialMpmInput.value = '';
  trialAutocorrelationInput.value = '';
  trialFftInput.value = '';
  if (seriesFitLine) seriesFitLine.textContent = '';
}

function markCaptureMeasurementsEdited(): void {
  if (pendingCaptureProvenance) {
    pendingCaptureProvenance = { ...pendingCaptureProvenance, measurementsEdited: true };
  }
}

for (const input of [trialYinInput, trialMpmInput, trialAutocorrelationInput, trialFftInput]) {
  input.addEventListener('input', markCaptureMeasurementsEdited);
}
trialFftInput.addEventListener('input', () => {
  try {
    renderSeriesFit(parseFftPeakList(trialFftInput.value), seriesFitLine);
  } catch (error) {
    if (seriesFitLine) {
      seriesFitLine.textContent = error instanceof Error
        ? 'FFT-піки не розібрано: ' + error.message
        : 'FFT-піки не розібрано.';
    }
  }
});

function numberOrNull(input: HTMLInputElement): number | null {
  if (input.value.trim() === '') return null;
  const value = Number(input.value);
  return Number.isFinite(value) ? value : Number.NaN;
}

function setNullableInput(input: HTMLInputElement, value: number | null): void {
  input.value = value === null ? '' : String(value);
}

function activeSession(): BansaxSession {
  const session = archive.sessions.find((item) => item.id === archive.activeSessionId);
  if (!session) throw new Error('Активну сесію Бансакса не знайдено.');
  return session;
}

function setStatus(message: string, error = false): void {
  saveStatus.textContent = message;
  saveStatus.classList.toggle('is-error', error);
}

function persistArchive(): void {
  try {
    localStorage.setItem(BANSAX_LAB_STORAGE_KEY, serializeBansaxLabArchive(archive));
    setStatus('Збережено локально в цьому браузері.');
  } catch (error) {
    setStatus(
      error instanceof Error
        ? 'Не вдалося зберегти локально: ' + error.message + '. Експортуй JSON.'
        : 'Не вдалося зберегти локально. Експортуй JSON.',
      true,
    );
  }
}

function renderSessionSelect(): void {
  const options = archive.sessions
    .slice()
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .map((session) => {
      const option = document.createElement('option');
      option.value = session.id;
      option.textContent = `${session.title} · ${session.trials.length} повт.`;
      option.selected = session.id === archive.activeSessionId;
      return option;
    });
  sessionSelect.replaceChildren(...options);
  deleteSessionButton.disabled = archive.sessions.length <= 1;
}

function renderSessionFields(): void {
  const session = activeSession();
  sessionNameInput.value = session.title;

  setNullableInput(geometryInputs.straightBodyLengthMm, session.geometry.straightBodyLengthMm);
  setNullableInput(geometryInputs.adapterCenterlineLengthMm, session.geometry.adapterCenterlineLengthMm);
  setNullableInput(geometryInputs.adapterBendDegrees, session.geometry.adapterBendDegrees);
  setNullableInput(geometryInputs.mouthpieceInsertionDepthMm, session.geometry.mouthpieceInsertionDepthMm);
  setNullableInput(geometryInputs.boreDiameterMm, session.geometry.boreDiameterMm);
  setNullableInput(geometryInputs.wallThicknessMm, session.geometry.wallThicknessMm);
  geometryInputs.jointStatus.value = session.geometry.jointStatus;
  geometryInputs.holeState.value = session.geometry.holeState;
  geometryInputs.notes.value = session.geometry.notes;

  reedInputs.makeModel.value = session.reed.makeModel;
  reedInputs.strength.value = session.reed.strength;
  reedInputs.moisture.value = session.reed.moisture;
  setNullableInput(reedInputs.soakMinutes, session.reed.soakMinutes);
  reedInputs.mouthpiecePositionNotes.value = session.reed.mouthpiecePositionNotes;

  setNullableInput(environmentInputs.temperatureC, session.environment.temperatureC);
  setNullableInput(environmentInputs.humidityPercent, session.environment.humidityPercent);
  generalNotesInput.value = session.generalNotes;
}

function formatHz(value: number | null): string {
  return value === null ? '—' : value.toLocaleString('uk-UA', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatCents(value: number | null): string {
  return value === null ? '—' : value.toLocaleString('uk-UA', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }) + ' ¢';
}

function formatModeGroup(mode: string, factor: string, factorValue: string): string {
  const value = factorValue ? ' · ' + factorValue : '';
  return modeLabel(mode as BansaxTrial['mode']) + ' · ' +
    factorLabel(factor as BansaxTrial['factor']) + value;
}

function renderSummary(): void {
  const groups = summarizeBansaxTrials(activeSession().trials);
  if (groups.length === 0) {
    summaryCards.replaceChildren();
    const empty = document.createElement('p');
    empty.className = 'lab-empty';
    empty.textContent = 'Додай повтори, щоб побачити стабільність режимів.';
    summaryCards.append(empty);
    return;
  }

  const cards = groups.map((group) => {
    const card = document.createElement('article');
    card.className = 'lab-summary-card';

    const heading = document.createElement('div');
    heading.className = 'lab-summary-heading';
    const title = document.createElement('h3');
    title.textContent = formatModeGroup(group.mode, group.factor, group.factorValue);
    const count = document.createElement('span');
    count.className = group.complete ? 'lab-completion is-complete' : 'lab-completion';
    count.textContent = `${group.frequencyCount}/3`;
    heading.append(title, count);

    const conditions = document.createElement('p');
    conditions.className = 'lab-summary-conditions';
    conditions.textContent = group.conditionsSnapshot
      ? 'Умови: ' + formatConditionsSnapshot(group.conditionsSnapshot)
      : 'Умови на момент повтору не зафіксовані (старий архів).';

    const median = document.createElement('strong');
    median.className = 'lab-summary-frequency';
    median.textContent = group.medianHz === null ? '—' : formatHz(group.medianHz) + ' Гц';

    const details = document.createElement('dl');
    const items: Array<[string, string]> = [
      ['Записів у групі', String(group.repeatCount)],
      ['Діапазон повторів', group.minHz === null || group.maxHz === null
        ? '—'
        : `${formatHz(group.minHz)}–${formatHz(group.maxHz)} Гц`],
      ['Розкид повторів', formatCents(group.repeatSpreadCents)],
      ['Вибіркове σ', group.sampleStdDevHz === null ? '—' : formatHz(group.sampleStdDevHz) + ' Гц'],
      ['Медіанна незгода оцінювачів', formatCents(group.medianEstimatorSpreadCents)],
    ];
    for (const [label, value] of items) {
      const wrapper = document.createElement('div');
      const term = document.createElement('dt');
      const description = document.createElement('dd');
      term.textContent = label;
      description.textContent = value;
      wrapper.append(term, description);
      details.append(wrapper);
    }

    card.append(heading, conditions, median, details);
    return card;
  });
  summaryCards.replaceChildren(...cards);
}

function formatCaptureFlag(value: boolean | null): string {
  return value === null ? '?' : value ? 'так' : 'ні';
}

function formatCaptureRate(value: number | null): string {
  return value === null
    ? 'не повідомлено'
    : (value / 1_000).toLocaleString('uk-UA', { maximumFractionDigits: 1 }) + ' кГц';
}

function formatCaptureQualityCompact(
  label: string,
  quality: NonNullable<BansaxTrial['captureProvenance']>['estimators']['yin'],
  totalFrameCount: number,
): string {
  const status = quality.status === 'stable' ? 'стаб.' : quality.status === 'unstable' ? 'нестаб.' : 'замало';
  const spread = quality.spreadP95P05Cents === null
    ? ''
    : ` · ${quality.spreadP95P05Cents.toLocaleString('uk-UA', { maximumFractionDigits: 1 })} ¢`;
  const octave = quality.octaveFlipDetected ? ' · октавний стрибок' : '';
  return `${label} ${status} ${quality.frameCount}/${totalFrameCount}${spread}${octave}`;
}

function formatCaptureProvenance(provenance: NonNullable<BansaxTrial['captureProvenance']>): string {
  const processing = provenance.audioProcessing;
  const duration = (provenance.captureDurationMs / 1_000).toLocaleString('uk-UA', { maximumFractionDigits: 2 });
  const quality = [
    formatCaptureQualityCompact('YIN', provenance.estimators.yin, provenance.totalFrameCount),
    formatCaptureQualityCompact('MPM', provenance.estimators.mpm, provenance.totalFrameCount),
    formatCaptureQualityCompact('AC', provenance.estimators.autocorrelation, provenance.totalFrameCount),
  ].join(' · ');
  const edits = provenance.measurementsEdited
    ? 'оцінки/FFT відредаговано вручну'
    : 'оцінки/FFT без ручних змін';

  return [
    'Мікрофон',
    `аналіз ${formatCaptureRate(provenance.audioContextSampleRateHz)}`,
    `вхід ${formatCaptureRate(provenance.mediaTrackSampleRateHz)}`,
    `факт ${duration} с`,
    `FFT ${provenance.analyserFftSize}`,
    `вікно оцінювачів ${provenance.estimatorWindowSamples}`,
    `крок кадрів ${provenance.frameIntervalMs} мс`,
    quality,
    `ехо ${formatCaptureFlag(processing.echoCancellationApplied)}`,
    `шум ${formatCaptureFlag(processing.noiseSuppressionApplied)}`,
    `AGC ${formatCaptureFlag(processing.autoGainControlApplied)}`,
    edits,
  ].join(' · ');
}

function formatSnapshotNumber(value: number | null, fractionDigits = 1): string {
  return value === null
    ? 'не зафіксовано'
    : value.toLocaleString('uk-UA', { maximumFractionDigits: fractionDigits });
}

function formatConditionsSnapshot(
  snapshot: NonNullable<BansaxTrial['conditionsSnapshot']>,
): string {
  const { geometry, reed, environment } = snapshot;
  const joint = {
    unknown: 'не перевірено',
    sealed: 'герметичний',
    leak: 'є витік',
  }[geometry.jointStatus];
  const holes = {
    none: 'без отворів',
    pilot: 'пілотний отвір',
    multiple: 'кілька отворів',
  }[geometry.holeState];
  const moisture = {
    unknown: 'стан не вказано',
    dry: 'суха',
    soaked: 'зволожена',
  }[reed.moisture];
  const reedName = reed.makeModel.trim() || 'модель не вказана';
  const reedStrength = reed.strength.trim() || 'міцність не вказана';
  const soak = reed.soakMinutes === null
    ? ''
    : ', ' + formatSnapshotNumber(reed.soakMinutes) + ' хв замочування';

  return [
    'корпус ' + formatSnapshotNumber(geometry.straightBodyLengthMm) + ' мм',
    'канал ⌀' + formatSnapshotNumber(geometry.boreDiameterMm) + ' мм',
    'стінка ' + formatSnapshotNumber(geometry.wallThicknessMm) + ' мм',
    'перехідник ' + formatSnapshotNumber(geometry.adapterBendDegrees) + '° / ' + formatSnapshotNumber(geometry.adapterCenterlineLengthMm) + ' мм',
    'посадка мундштука ' + formatSnapshotNumber(geometry.mouthpieceInsertionDepthMm) + ' мм',
    'стик: ' + joint,
    'отвори: ' + holes,
    'тростина: ' + reedName + ', ' + reedStrength + ', ' + moisture + soak,
    'T ' + formatSnapshotNumber(environment.temperatureC) + ' °C',
    'RH ' + formatSnapshotNumber(environment.humidityPercent) + ' %',
    geometry.notes ? 'примітки геометрії: ' + geometry.notes : '',
    reed.mouthpiecePositionNotes ? 'посадка/позиція: ' + reed.mouthpiecePositionNotes : '',
  ].filter(Boolean).join(' · ');
}
function renderTrials(): void {
  const trials = activeSession().trials
    .slice()
    .sort((a, b) => a.capturedAt.localeCompare(b.capturedAt) || a.repeatIndex - b.repeatIndex);

  trialCount.textContent = `${trials.length} ${trials.length === 1 ? 'запис' : 'записів'}`;
  if (trials.length === 0) {
    const row = document.createElement('tr');
    const cell = document.createElement('td');
    cell.colSpan = 11;
    cell.className = 'lab-empty';
    cell.textContent = 'Поки немає записів.';
    row.append(cell);
    trialRows.replaceChildren(row);
    return;
  }

  const rows = trials.map((trial) => {
    const row = document.createElement('tr');
    const values = [
      modeLabel(trial.mode),
      formatModeGroup(trial.mode, trial.factor, trial.factorValue).split(' · ').slice(1).join(' · '),
      String(trial.repeatIndex),
      formatHz(trial.fundamentalHz),
      formatHz(trial.yinHz),
      formatHz(trial.mpmHz),
      formatHz(trial.autocorrelationHz),
      formatHz(estimatorConsensusHz(trial)),
      formatCents(estimatorSpreadCents(trial)),
    ];
    for (const value of values) {
      const cell = document.createElement('td');
      cell.textContent = value;
      row.append(cell);
    }

    const fftCell = document.createElement('td');
    fftCell.textContent = trial.fftPeaks
      .map((peak) => `${formatHz(peak.frequencyHz)}${peak.levelDb === null ? '' : ':' + peak.levelDb + ' дБ'}`)
      .join(' · ') || '—';
    const provenance = document.createElement('span');
    provenance.className = 'lab-capture-provenance';
    provenance.textContent = trial.captureProvenance
      ? formatCaptureProvenance(trial.captureProvenance)
      : 'Походження не зафіксовано (ручний ввід або старий архів).';
    fftCell.append(provenance);

    const conditions = document.createElement('span');
    conditions.className = 'lab-conditions-snapshot';
    conditions.textContent = trial.conditionsSnapshot
      ? 'Умови на момент повтору: ' + formatConditionsSnapshot(trial.conditionsSnapshot)
      : 'Умови на момент повтору не зафіксовані (старий архів).';
    fftCell.append(conditions);
    row.append(fftCell);

    const actionCell = document.createElement('td');
    const removeButton = document.createElement('button');
    removeButton.className = 'lab-remove';
    removeButton.type = 'button';
    removeButton.textContent = 'Видалити';
    removeButton.setAttribute('aria-label', `Видалити повтор ${trial.repeatIndex}, ${modeLabel(trial.mode)}`);
    removeButton.dataset.trialId = trial.id;
    actionCell.append(removeButton);
    row.append(actionCell);
    return row;
  });
  trialRows.replaceChildren(...rows);
}

function renderAll(): void {
  renderSessionSelect();
  renderSessionFields();
  renderSummary();
  renderTrials();
  updateNextRepeat();
}

function captureMetadata(): BansaxSession {
  const session = activeSession();
  const next = updateBansaxSession(session, {
    title: sessionNameInput.value.trim() || 'Бансакс · без назви',
    geometry: {
      straightBodyLengthMm: numberOrNull(geometryInputs.straightBodyLengthMm),
      adapterCenterlineLengthMm: numberOrNull(geometryInputs.adapterCenterlineLengthMm),
      adapterBendDegrees: numberOrNull(geometryInputs.adapterBendDegrees),
      mouthpieceInsertionDepthMm: numberOrNull(geometryInputs.mouthpieceInsertionDepthMm),
      boreDiameterMm: numberOrNull(geometryInputs.boreDiameterMm),
      wallThicknessMm: numberOrNull(geometryInputs.wallThicknessMm),
      jointStatus: geometryInputs.jointStatus.value as BansaxSession['geometry']['jointStatus'],
      holeState: geometryInputs.holeState.value as BansaxSession['geometry']['holeState'],
      notes: geometryInputs.notes.value,
    },
    reed: {
      makeModel: reedInputs.makeModel.value,
      strength: reedInputs.strength.value,
      moisture: reedInputs.moisture.value as BansaxSession['reed']['moisture'],
      soakMinutes: numberOrNull(reedInputs.soakMinutes),
      mouthpiecePositionNotes: reedInputs.mouthpiecePositionNotes.value,
    },
    environment: {
      temperatureC: numberOrNull(environmentInputs.temperatureC),
      humidityPercent: numberOrNull(environmentInputs.humidityPercent),
    },
    generalNotes: generalNotesInput.value,
  });
  archive = upsertBansaxSession(archive, next);
  persistArchive();
  renderSessionSelect();
  renderSummary();
  return next;
}

function nextAvailableRepeat(): number {
  const mode = trialModeInput.value as BansaxTrial['mode'];
  const factor = trialFactorInput.value as BansaxTrial['factor'];
  const factorValue = trialFactorValueInput.value.trim().toLocaleLowerCase();
  const session = activeSession();
  const currentConditionsKey = bansaxConditionsSnapshotKey({
    schemaVersion: 1,
    geometry: session.geometry,
    reed: session.reed,
    environment: session.environment,
  });
  const taken = new Set(session.trials
    .filter((trial) => trial.mode === mode && trial.factor === factor &&
      trial.factorValue.toLocaleLowerCase() === factorValue &&
      bansaxConditionsSnapshotKey(trial.conditionsSnapshot) === currentConditionsKey)
    .map((trial) => trial.repeatIndex));
  for (let repeat = 1; repeat <= 20; repeat += 1) {
    if (!taken.has(repeat)) return repeat;
  }
  return 20;
}

function updateNextRepeat(): void {
  trialRepeatInput.value = String(nextAvailableRepeat());
}

function makeTrialId(now: string): string {
  return `trial-${Date.parse(now).toString(36)}-${Math.floor(Math.random() * 0x1_0000_0000).toString(16)}`;
}

function clearTrialFields(): void {
  clearCapturedMeasurements();
  trialNotesInput.value = '';
  updateNextRepeat();
}

function formatCaptureQuality(
  label: string,
  quality: { status: 'stable' | 'unstable' | 'insufficient'; frameCount: number; spreadP95P05Cents: number | null; octaveFlipDetected: boolean },
  totalFrameCount: number,
): string {
  const support = `${quality.frameCount}/${totalFrameCount} кадрів`;
  const spread = quality.spreadP95P05Cents === null
    ? 'розкид невідомий'
    : `P05–P95 ${quality.spreadP95P05Cents.toFixed(1)} ¢`;
  if (quality.status === 'insufficient') return `${label} ${support}: замало надійних кадрів (${spread})`;
  if (quality.status === 'unstable') {
    return `${label} ${support}: нестабільно (${spread}${quality.octaveFlipDetected ? ', октавний стрибок' : ''})`;
  }
  return `${label} ${support}: стабільно (${spread})`;
}

function setCaptureControls(active: boolean): void {
  captureButton.disabled = active;
  cancelCaptureButton.disabled = !active;
}

function cancelBansaxCapture(): void {
  if (!captureButton.disabled) return;
  captureGeneration += 1;
  activeCaptureCleanup?.();
  activeCaptureCleanup = null;
  setCaptureControls(false);
  captureStatus.textContent = 'Захоплення зупинено. Поточний повтор не змінено.';
  captureStatus.classList.remove('is-error');
}

async function captureBansaxTrial(): Promise<void> {
  if (captureButton.disabled) return;
  const request = ++captureGeneration;
  clearCapturedMeasurements();
  let stream: MediaStream | null = null;
  let trackSettings: MediaTrackSettings | null = null;
  let audioContext: AudioContext | null = null;
  let source: MediaStreamAudioSourceNode | null = null;
  let analyser: AnalyserNode | null = null;
  let intervalId: number | null = null;
  let finishCapture: (() => void) | null = null;
  let cleaned = false;

  const cleanup = (): void => {
    if (cleaned) return;
    cleaned = true;
    if (intervalId !== null) window.clearInterval(intervalId);
    source?.disconnect();
    stream?.getTracks().forEach((track) => track.stop());
    if (audioContext && audioContext.state !== 'closed') {
      void audioContext.close().catch(() => undefined);
    }
    finishCapture?.();
  };

  activeCaptureCleanup = cleanup;
  setCaptureControls(true);
  captureStatus.classList.remove('is-error');
  captureStatus.textContent = 'Очікую дозвіл на мікрофон…';

  try {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Браузер не надає доступу до мікрофона. Відкрий сторінку через HTTPS або localhost.');
    }

    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
    });
    if (request !== captureGeneration) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }
    trackSettings = stream.getAudioTracks()[0]?.getSettings() ?? null;

    audioContext = new AudioContext();
    await audioContext.resume();
    if (request !== captureGeneration) return;

    source = audioContext.createMediaStreamSource(stream);
    analyser = audioContext.createAnalyser();
    analyser.fftSize = 8192;
    const analyserNode = analyser;
    analyser.smoothingTimeConstant = 0;
    source.connect(analyser);

    const sampleBuffer = new Float32Array(analyser.fftSize);
    const sampleRate = audioContext.sampleRate;
    const estimatorWindowSamples = Math.min(sampleBuffer.length, 4_096);
    const spectrumWindowSamples = sampleBuffer.length;
    const frames: BansaxCaptureFrame[] = [];
    const spectrumFrames: Float32Array[] = [];
    const startedAt = performance.now();

    captureStatus.textContent = 'Слухаю сигнал… тримай обраний режим рівно й без переходу на інший регістр.';

    await new Promise<void>((resolve) => {
      finishCapture = resolve;

      const collectFrame = (): void => {
        if (request !== captureGeneration || !analyser) {
          resolve();
          return;
        }

        analyser.getFloatTimeDomainData(sampleBuffer);
        const snapshot = new Float32Array(sampleBuffer);
        spectrumFrames.push(snapshot);
        const analysisSamples = snapshot.length > estimatorWindowSamples
          ? snapshot.subarray(snapshot.length - estimatorWindowSamples)
          : snapshot;

        const yin = detectPitchYin(analysisSamples, sampleRate, {
          minFrequencyHz: BANSAX_CAPTURE_MIN_HZ,
          maxFrequencyHz: BANSAX_CAPTURE_MAX_HZ,
          threshold: 0.16,
        });
        const mpm = detectPitchMpm(analysisSamples, sampleRate, {
          minFrequencyHz: BANSAX_CAPTURE_MIN_HZ,
          maxFrequencyHz: BANSAX_CAPTURE_MAX_HZ,
        });
        const autocorrelation = detectPitchAutocorrelation(analysisSamples, sampleRate, {
          minFrequencyHz: BANSAX_CAPTURE_MIN_HZ,
          maxFrequencyHz: BANSAX_CAPTURE_MAX_HZ,
          threshold: 0.65,
        });

        frames.push({
          yinHz: yin?.frequencyHz ?? null,
          yinPeriodicity: yin?.periodicity ?? null,
          mpmHz: mpm?.frequencyHz ?? null,
          mpmClarity: mpm?.clarity ?? null,
          autocorrelationHz: autocorrelation?.frequencyHz ?? null,
          autocorrelationPeriodicity: autocorrelation?.periodicity ?? null,
        });

        const summary = summarizeBansaxCaptureFrames(frames);
        const elapsed = Math.min(BANSAX_CAPTURE_DURATION_MS, performance.now() - startedAt);
        captureStatus.textContent =
          `Захоплення ${(elapsed / 1_000).toFixed(1)}/2,4 с · придатні кадри ${summary.validFrameCount}/${summary.totalFrameCount}.`;

        if (elapsed >= BANSAX_CAPTURE_DURATION_MS) resolve();
      };

      collectFrame();
      intervalId = window.setInterval(collectFrame, BANSAX_CAPTURE_INTERVAL_MS);
    });

    if (request !== captureGeneration) return;

    const summary = summarizeBansaxCaptureFrames(frames);
    const averagedSpectrum = averageBansaxSpectra(spectrumFrames, sampleRate);
    const peaks = averagedSpectrum ? findBansaxSpectrumPeaks(averagedSpectrum) : [];
    pendingCaptureProvenance = {
      schemaVersion: 1,
      audioContextSampleRateHz: sampleRate,
      mediaTrackSampleRateHz: typeof trackSettings?.sampleRate === 'number'
        ? trackSettings.sampleRate
        : null,
      analyserFftSize: analyserNode.fftSize,
      estimatorWindowSamples,
      spectrumWindowSamples,
      captureDurationMs: Math.max(1, Math.round(performance.now() - startedAt)),
      frameIntervalMs: BANSAX_CAPTURE_INTERVAL_MS,
      totalFrameCount: frames.length,
      estimators: {
        yin: summary.yinQuality,
        mpm: summary.mpmQuality,
        autocorrelation: summary.autocorrelationQuality,
      },
      audioProcessing: {
        echoCancellationRequested: false,
        noiseSuppressionRequested: false,
        autoGainControlRequested: false,
        echoCancellationApplied: typeof trackSettings?.echoCancellation === 'boolean'
          ? trackSettings.echoCancellation
          : null,
        noiseSuppressionApplied: typeof trackSettings?.noiseSuppression === 'boolean'
          ? trackSettings.noiseSuppression
          : null,
        autoGainControlApplied: typeof trackSettings?.autoGainControl === 'boolean'
          ? trackSettings.autoGainControl
          : null,
      },
      measurementsEdited: false,
    };

    setNullableInput(trialYinInput, summary.yinHz);
    setNullableInput(trialMpmInput, summary.mpmHz);
    setNullableInput(trialAutocorrelationInput, summary.autocorrelationHz);
    trialFftInput.value = peaks
      .map((peak) => `${peak.frequencyHz.toFixed(1)}:${peak.levelDb.toFixed(1)}`)
      .join('\n');

    renderSeriesFit(peaks, seriesFitLine);

    const available = [
      summary.yinHz !== null ? 'YIN' : null,
      summary.mpmHz !== null ? 'MPM' : null,
      summary.autocorrelationHz !== null ? 'AC' : null,
    ].filter((name): name is string => name !== null);

    const estimatorFrameCounts = [
      formatCaptureQuality('YIN', summary.yinQuality, summary.totalFrameCount),
      formatCaptureQuality('MPM', summary.mpmQuality, summary.totalFrameCount),
      formatCaptureQuality('AC', summary.autocorrelationQuality, summary.totalFrameCount),
    ].join(' · ');
    const processingWarnings = [
      ['AEC', pendingCaptureProvenance.audioProcessing.echoCancellationApplied],
      ['noise suppression', pendingCaptureProvenance.audioProcessing.noiseSuppressionApplied],
      ['AGC', pendingCaptureProvenance.audioProcessing.autoGainControlApplied],
    ].filter((entry) => entry[1] === true).map((entry) => entry[0]);
    const processingUnknown = [
      pendingCaptureProvenance.audioProcessing.echoCancellationApplied,
      pendingCaptureProvenance.audioProcessing.noiseSuppressionApplied,
      pendingCaptureProvenance.audioProcessing.autoGainControlApplied,
    ].some((value) => value === null);
    const processingNote = processingWarnings.length > 0
      ? ` Браузер залишив увімкненим: ${processingWarnings.join(', ')}.`
      : processingUnknown
        ? ' Браузер не повідомив усі фактичні налаштування аудіообробки.'
        : ' Аудіообробка мікрофона фактично вимкнена.';
    captureStatus.textContent = available.length > 0
      ? `Готово: ${summary.validFrameCount}/${summary.totalFrameCount} придатних кадрів · ${estimatorFrameCounts} · ${available.join(' / ')} · ${peaks.length} FFT-піків. F₀ не змінено — обери його після перегляду спектра.${processingNote}`
      : `Не вдалося отримати стабільну оцінку. ${estimatorFrameCounts} · FFT-піків: ${peaks.length}. Перевір рівень сигналу й повтори запис.${processingNote}`;
    captureStatus.classList.toggle('is-error', available.length === 0);
    trialStatus.textContent = available.length > 0
      ? 'Автоматичні оцінки заповнено логарифмічними медіанами стабільних кадрів. Перевір спектр і вручну обери основну частоту F₀.'
      : 'Немає достатньо стабільних оцінок. Ручний запис усе ще доступний.';
    trialStatus.classList.toggle('is-error', available.length === 0);
  } catch (error) {
    if (request !== captureGeneration) return;
    const message = error instanceof Error ? error.message : 'Невідома помилка мікрофона.';
    captureStatus.textContent = 'Захоплення не виконано: ' + message;
    captureStatus.classList.add('is-error');
  } finally {
    cleanup();
    if (request === captureGeneration) {
      activeCaptureCleanup = null;
      setCaptureControls(false);
    }
  }
}

function createTrialFromForm(): BansaxTrial {
  const now = new Date().toISOString();
  return {
    id: makeTrialId(now),
    mode: trialModeInput.value as BansaxTrial['mode'],
    factor: trialFactorInput.value as BansaxTrial['factor'],
    factorValue: trialFactorValueInput.value.trim(),
    repeatIndex: Number(trialRepeatInput.value),
    capturedAt: now,
    fundamentalHz: numberOrNull(trialFundamentalInput),
    yinHz: numberOrNull(trialYinInput),
    mpmHz: numberOrNull(trialMpmInput),
    autocorrelationHz: numberOrNull(trialAutocorrelationInput),
    fftPeaks: parseFftPeakList(trialFftInput.value),
    captureProvenance: pendingCaptureProvenance,
    embouchureNotes: trialNotesInput.value,
  };
}

function downloadFile(filename: string, contents: string, mimeType: string): void {
  const blob = new Blob([contents], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.hidden = true;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function safeFilename(value: string): string {
  return value.normalize('NFKD')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/gu, '')
    .toLowerCase() || 'bansax-session';
}

function loadArchive(): BansaxLabArchive {
  try {
    const raw = localStorage.getItem(BANSAX_LAB_STORAGE_KEY);
    if (raw) return parseBansaxLabArchive(raw);
  } catch (error) {
    setStatus(error instanceof Error ? 'Локальний архів не прочитано: ' + error.message : 'Локальний архів не прочитано.', true);
  }
  return createBansaxLabArchive(createBansaxSession());
}

let archive = loadArchive();

function handleMetadataChange(): void {
  try {
    captureMetadata();
    updateNextRepeat();
  } catch (error) {
    setStatus(error instanceof Error ? error.message : 'Перевір значення полів.', true);
  }
}

for (const input of [
  sessionNameInput,
  ...Object.values(geometryInputs),
  ...Object.values(reedInputs),
  ...Object.values(environmentInputs),
  generalNotesInput,
]) {
  input.addEventListener('change', handleMetadataChange);
}

sessionSelect.addEventListener('change', () => {
  try {
    archive = setActiveBansaxSession(archive, sessionSelect.value);
    persistArchive();
    renderSessionFields();
    renderSummary();
    renderTrials();
    clearTrialFields();
  } catch (error) {
    setStatus(error instanceof Error ? error.message : 'Не вдалося відкрити сесію.', true);
  }
});

newSessionButton.addEventListener('click', () => {
  try {
    const now = new Date().toISOString();
    const session = createBansaxSession({
      now,
      title: 'Бансакс · ' + new Date(now).toLocaleString('uk-UA'),
    });
    archive = upsertBansaxSession(archive, session);
    persistArchive();
    renderAll();
    setStatus('Створено нову сесію. Виміряй геометрію перед початком серії.');
  } catch (error) {
    setStatus(
      error instanceof Error ? error.message : 'Не вдалося створити сесію.',
      true,
    );
  }
});

deleteSessionButton.addEventListener('click', () => {
  if (archive.sessions.length <= 1) {
    setStatus('Останню сесію не можна видалити.', true);
    return;
  }
  const session = activeSession();
  const confirmation = window.confirm(
    `Видалити сесію «${session.title}» разом із ${session.trials.length} повторами? Перед видаленням переконайся, що архів експортовано.`,
  );
  if (!confirmation) return;
  try {
    archive = removeBansaxSession(archive, session.id);
    persistArchive();
    renderAll();
    setStatus('Сесію видалено. Інші сесії та їхні виміри збережено.');
  } catch (error) {
    setStatus(error instanceof Error ? error.message : 'Не вдалося видалити сесію.', true);
  }
});

for (const input of [trialModeInput, trialFactorInput, trialFactorValueInput]) {
  input.addEventListener('change', () => {
    clearCapturedMeasurements();
    updateNextRepeat();
  });
}

captureButton.addEventListener('click', () => void captureBansaxTrial());
cancelCaptureButton.addEventListener('click', cancelBansaxCapture);
window.addEventListener('pagehide', cancelBansaxCapture);

trialForm.addEventListener('submit', (event) => {
  event.preventDefault();
  try {
    captureMetadata();
    const trial = createTrialFromForm();
    const updated = addBansaxTrial(activeSession(), trial);
    archive = upsertBansaxSession(archive, updated);
    persistArchive();
    renderSummary();
    renderTrials();
    renderSessionSelect();
    clearTrialFields();
    trialStatus.textContent = 'Повтор збережено. Геометрію й умови сесії залишено без змін.';
    trialStatus.classList.remove('is-error');
  } catch (error) {
    trialStatus.textContent = error instanceof Error ? error.message : 'Не вдалося зберегти повтор.';
    trialStatus.classList.add('is-error');
  }
});

trialRows.addEventListener('click', (event) => {
  const target = event.target;
  if (!(target instanceof Element)) return;
  const button = target.closest<HTMLButtonElement>('button[data-trial-id]');
  if (!button) return;
  try {
    const updated = removeBansaxTrial(activeSession(), button.dataset.trialId ?? '');
    archive = upsertBansaxSession(archive, updated);
    persistArchive();
    renderSummary();
    renderTrials();
    renderSessionSelect();
    updateNextRepeat();
  } catch (error) {
    setStatus(error instanceof Error ? error.message : 'Не вдалося видалити повтор.', true);
  }
});

exportJsonButton.addEventListener('click', () => {
  const name = safeFilename(activeSession().title);
  downloadFile(`bansax-archive-${name}.json`, serializeBansaxLabArchive(archive), 'application/json;charset=utf-8');
});

exportCsvButton.addEventListener('click', () => {
  const session = activeSession();
  downloadFile(`bansax-${safeFilename(session.title)}.csv`, bansaxSessionToCsv(session), 'text/csv;charset=utf-8');
});

importArchiveButton.addEventListener('click', () => importFileInput.click());
importFileInput.addEventListener('change', async () => {
  const file = importFileInput.files?.[0];
  if (!file) return;
  try {
    const imported = parseBansaxLabArchive(await file.text());
    if (archive.sessions.length > 0 && !window.confirm('Замінити поточний локальний архів імпортованим? Перед заміною експортуй резервну копію.')) {
      importFileInput.value = '';
      return;
    }
    archive = imported;
    persistArchive();
    renderAll();
    setStatus(`Імпортовано ${archive.sessions.length} сесій.`);
  } catch (error) {
    setStatus(error instanceof Error ? 'Імпорт не виконано: ' + error.message : 'Імпорт не виконано.', true);
  } finally {
    importFileInput.value = '';
  }
});

function registerPwa(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator) || !window.isSecureContext) return;
  const baseUrl = new URL(import.meta.env.BASE_URL, window.location.origin);
  const workerUrl = new URL('service-worker.js', baseUrl);
  navigator.serviceWorker.register(workerUrl, { scope: baseUrl.pathname }).catch((error: unknown) => {
    console.warn('Не вдалося зареєструвати офлайн-кеш Natural Tuner.', error);
  });
}

registerPwa();
renderAll();


/**
 * Показати, чи утворюють піки одну непарну серію.
 *
 * Числа, а не вердикт: за трьох піків будь-який висновок слабкий, і це мусить
 * бути видно з тексту. Коли доказів замало — так і написано, без «ймовірно».
 */
function renderSeriesFit(
  peaks: ReadonlyArray<{ frequencyHz: number }>,
  target: HTMLElement | null,
): void {
  if (!target) return;
  if (peaks.length < 2) {
    target.textContent = peaks.length === 0
      ? 'FFT-піків не знайдено — серію не з чого складати.'
      : 'Один пік: серію з нього не скласти. Запиши сталий тон довше.';
    return;
  }

  const fits = rankSeriesFits(peaks.map((peak) => ({ frequencyHz: peak.frequencyHz })));
  const best = fits[0];
  if (!best) {
    target.textContent = 'FFT-піків не знайдено — серію не з чого складати.';
    return;
  }
  const enough = hasEnoughEvidence(best);
  const partials = best.matches.map((match: { partial: number }) => match.partial).join(':');
  const summary =
    `Кандидат F₀: ${best.fundamentalHz.toFixed(1)} Гц — ${best.matched} з ${best.total} піків ` +
    `на непарних часткових ${partials}, середнє відхилення ${best.meanAbsCents.toFixed(0)} ¢, ` +
    `найгірше ${best.worstCents.toFixed(0)} ¢.`;
  const source = best.fundamentalObserved
    ? 'Пік основної частоти присутній у виміряному спектрі.'
    : 'Пік F₀ не виявлений: кандидат математично виведений із вищих часткових тонів, це не пряме вимірювання.';
  target.textContent = enough
    ? `${summary} ${source} Є достатні підстави говорити про непарну серію, але F₀ лишається на ручному підтвердженні.`
    : `${summary} ${source} Доказів замало: потрібно щонайменше три точні збіги. Запиши довший сталий тон.`;
}
