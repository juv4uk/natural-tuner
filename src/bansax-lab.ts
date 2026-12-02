import './bansax-lab.css';
import { detectPitchAutocorrelation } from './audio/autocorrelation';
import { detectPitchMpm } from './audio/mpm';
import { detectPitchYin } from './audio/yin';
import {
  averageBansaxSpectra,
  findBansaxSpectrumPeaks,
  summarizeBansaxCaptureFrames,
  type BansaxCaptureFrame,
  type BansaxEstimatorStability,
} from './core/bansax-capture';
import {
  BANSAX_LAB_STORAGE_KEY,
  addBansaxTrial,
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
  type BansaxCaptureMetadata,
  type BansaxCaptureEstimatorStability,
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
let pendingCaptureMetadata: BansaxCaptureMetadata | null = null;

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

function captureStabilityMessage(
  estimator: string,
  stability: BansaxEstimatorStability,
): string | null {
  const spread = stability.percentileSpreadCents === null
    ? ''
    : ` · P05–P95 ${formatCents(stability.percentileSpreadCents)}`;
  const mad = stability.madCents === null ? '' : ` · MAD ${formatCents(stability.madCents)}`;

  switch (stability.status) {
    case 'insufficient':
      return null;
    case 'octave-flip':
      return `${estimator}: октавне перемикання; оцінку приховано${spread}.`;
    case 'multimodal':
      return `${estimator}: кілька кластерів висоти; оцінку приховано${spread}.`;
    case 'wide-spread':
      return `${estimator}: широкий розкид; оцінку приховано${mad}${spread}.`;
    case 'stable':
      return stability.outlierFrameCount > 0
        ? `${estimator}: ${stability.outlierFrameCount} ізольований кадр не змінив стійкий центр.`
        : null;
  }
}

function captureStabilityLabel(status: BansaxCaptureEstimatorStability['status']): string {
  switch (status) {
    case 'insufficient': return 'замало кадрів';
    case 'stable': return 'стабільно';
    case 'octave-flip': return 'октавне перемикання';
    case 'multimodal': return 'кілька кластерів';
    case 'wide-spread': return 'широкий розкид';
  }
}

function captureStabilityMetadata(
  stability: BansaxEstimatorStability,
): BansaxCaptureEstimatorStability {
  return {
    status: stability.status,
    madCents: stability.madCents,
    percentileSpreadCents: stability.percentileSpreadCents,
    outlierFrameCount: stability.outlierFrameCount,
    largestGapCents: stability.largestGapCents,
  };
}

function captureSettingLabel(value: boolean | null): string {
  return value === null ? 'не повідомлено' : value ? 'увімкнено' : 'вимкнено';
}

function shortCaptureSettingLabel(value: boolean | null): string {
  return value === null ? '?' : value ? 'так' : 'ні';
}

function captureSampleRateLabel(value: number): string {
  return (value / 1_000).toLocaleString('uk-UA', { maximumFractionDigits: 1 }) + ' кГц';
}

function discardPendingCaptureMetadata(reason: string): void {
  if (pendingCaptureMetadata === null) return;
  pendingCaptureMetadata = null;
  captureStatus.textContent = 'Метадані мікрофонного захоплення відв’язано: ' + reason +
    '. Збережений повтор буде позначено як ручний.';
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
    count.textContent = `${group.repeatCount}/3`;
    heading.append(title, count);

    const median = document.createElement('strong');
    median.className = 'lab-summary-frequency';
    median.textContent = group.medianHz === null ? '—' : formatHz(group.medianHz) + ' Гц';

    const details = document.createElement('dl');
    const items: Array<[string, string]> = [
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

    card.append(heading, median, details);
    return card;
  });
  summaryCards.replaceChildren(...cards);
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
    const fftText = trial.fftPeaks
      .map((peak) => `${formatHz(peak.frequencyHz)}${peak.levelDb === null ? '' : ':' + peak.levelDb + ' дБ'}`)
      .join(' · ') || '—';
    fftCell.append(document.createTextNode(fftText));
    if (trial.captureMetadata) {
      const metadata = trial.captureMetadata;
      const details = document.createElement('small');
      details.className = 'lab-capture-provenance';
      const stabilityEntries: Array<[string, BansaxCaptureEstimatorStability | null]> = [
        ['YIN', metadata.yinStability],
        ['MPM', metadata.mpmStability],
        ['AC', metadata.autocorrelationStability],
      ];
      const stabilityText = stabilityEntries
        .filter((entry): entry is [string, BansaxCaptureEstimatorStability] => entry[1] !== null)
        .map(([name, stability]) => {
          const mad = stability.madCents === null ? '' : ` · MAD ${formatCents(stability.madCents)}`;
          const spread = stability.percentileSpreadCents === null
            ? ''
            : ` · P05–P95 ${formatCents(stability.percentileSpreadCents)}`;
          return `${name}: ${captureStabilityLabel(stability.status)}${mad}${spread}`;
        })
        .join(' / ');
      details.textContent =
        `Мікрофон · аналіз ${captureSampleRateLabel(metadata.analysisSampleRateHz)} · ` +
        `вхід ${metadata.inputSampleRateHz === null ? '—' : captureSampleRateLabel(metadata.inputSampleRateHz)} · FFT ${metadata.windowSizeSamples} · ` +
        `${metadata.validFrameCount}/${metadata.totalFrameCount} кадрів · ` +
        `EC ${shortCaptureSettingLabel(metadata.echoCancellation)} / ` +
        `NS ${shortCaptureSettingLabel(metadata.noiseSuppression)} / ` +
        `AGC ${shortCaptureSettingLabel(metadata.autoGainControl)}` +
        (stabilityText ? ` · ${stabilityText}` : '');
      fftCell.append(document.createElement('br'), details);
    }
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
  const taken = new Set(activeSession().trials
    .filter((trial) => trial.mode === mode && trial.factor === factor &&
      trial.factorValue.toLocaleLowerCase() === factorValue)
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
  pendingCaptureMetadata = null;
  trialFundamentalInput.value = '';
  trialYinInput.value = '';
  trialMpmInput.value = '';
  trialAutocorrelationInput.value = '';
  trialFftInput.value = '';
  trialNotesInput.value = '';
  updateNextRepeat();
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
  pendingCaptureMetadata = null;
  const request = ++captureGeneration;
  let stream: MediaStream | null = null;
  let audioContext: AudioContext | null = null;
  let source: MediaStreamAudioSourceNode | null = null;
  let analyser: AnalyserNode | null = null;
  let inputTrackSettings: MediaTrackSettings = {};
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
    const audioTrack = stream.getAudioTracks()[0];
    if (!audioTrack) throw new Error('Мікрофон не надав аудіодоріжку.');
    inputTrackSettings = typeof audioTrack.getSettings === 'function' ? audioTrack.getSettings() : {};
    if (request !== captureGeneration) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }

    audioContext = new AudioContext();
    await audioContext.resume();
    if (request !== captureGeneration) return;

    source = audioContext.createMediaStreamSource(stream);
    analyser = audioContext.createAnalyser();
    analyser.fftSize = 8192;
    analyser.smoothingTimeConstant = 0;
    source.connect(analyser);

    const sampleBuffer = new Float32Array(analyser.fftSize);
    const sampleRate = audioContext.sampleRate;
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
        const analysisSamples = snapshot.length > 4_096
          ? snapshot.subarray(snapshot.length - 4_096)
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

    if (!analyser) throw new Error('Аналізатор мікрофона не готовий.');
    const summary = summarizeBansaxCaptureFrames(frames);
    const averagedSpectrum = averageBansaxSpectra(spectrumFrames, sampleRate);
    const peaks = averagedSpectrum ? findBansaxSpectrumPeaks(averagedSpectrum) : [];
    const actualDurationMs = Math.max(1, Math.round(performance.now() - startedAt));
    const captureMetadata: BansaxCaptureMetadata = {
      analysisSampleRateHz: sampleRate,
      inputSampleRateHz: Number.isFinite(inputTrackSettings.sampleRate) ? inputTrackSettings.sampleRate! : null,
      windowSizeSamples: analyser.fftSize,
      requestedDurationMs: BANSAX_CAPTURE_DURATION_MS,
      actualDurationMs,
      totalFrameCount: summary.totalFrameCount,
      validFrameCount: summary.validFrameCount,
      yinFrameCount: summary.yinFrameCount,
      mpmFrameCount: summary.mpmFrameCount,
      autocorrelationFrameCount: summary.autocorrelationFrameCount,
      yinStability: captureStabilityMetadata(summary.yinStability),
      mpmStability: captureStabilityMetadata(summary.mpmStability),
      autocorrelationStability: captureStabilityMetadata(summary.autocorrelationStability),
      echoCancellation: typeof inputTrackSettings.echoCancellation === 'boolean' ? inputTrackSettings.echoCancellation : null,
      noiseSuppression: typeof inputTrackSettings.noiseSuppression === 'boolean' ? inputTrackSettings.noiseSuppression : null,
      autoGainControl: typeof inputTrackSettings.autoGainControl === 'boolean' ? inputTrackSettings.autoGainControl : null,
    };
    pendingCaptureMetadata = captureMetadata;

    setNullableInput(trialYinInput, summary.yinHz);
    setNullableInput(trialMpmInput, summary.mpmHz);
    setNullableInput(trialAutocorrelationInput, summary.autocorrelationHz);
    trialFftInput.value = peaks
      .map((peak) => `${peak.frequencyHz.toFixed(1)}:${peak.levelDb.toFixed(1)}`)
      .join('\n');

    const available = [
      summary.yinHz !== null ? 'YIN' : null,
      summary.mpmHz !== null ? 'MPM' : null,
      summary.autocorrelationHz !== null ? 'AC' : null,
    ].filter((name): name is string => name !== null);
    const stabilityMessages = [
      captureStabilityMessage('YIN', summary.yinStability),
      captureStabilityMessage('MPM', summary.mpmStability),
      captureStabilityMessage('AC', summary.autocorrelationStability),
    ].filter((message): message is string => message !== null);
    const stabilitySummary = stabilityMessages.length > 0
      ? ` Стійкість кадрів: ${stabilityMessages.join(' ')}`
      : '';

    const micSettingsSummary =
      `аналіз ${captureSampleRateLabel(captureMetadata.analysisSampleRateHz)} · вхід ${captureMetadata.inputSampleRateHz === null ? 'не повідомлено' : captureSampleRateLabel(captureMetadata.inputSampleRateHz)} · ` +
      `FFT-вікно ${captureMetadata.windowSizeSamples} · тривалість ${(captureMetadata.actualDurationMs / 1_000).toLocaleString('uk-UA', { maximumFractionDigits: 2 })} с · ` +
      `ехо ${captureSettingLabel(captureMetadata.echoCancellation)} · шум ${captureSettingLabel(captureMetadata.noiseSuppression)} · ` +
      `автопідсилення ${captureSettingLabel(captureMetadata.autoGainControl)}`;
    const processingStillEnabled = [
      captureMetadata.echoCancellation,
      captureMetadata.noiseSuppression,
      captureMetadata.autoGainControl,
    ].some((setting) => setting === true);
    const settingsUnknown = [
      captureMetadata.echoCancellation,
      captureMetadata.noiseSuppression,
      captureMetadata.autoGainControl,
    ].some((setting) => setting === null);
    captureStatus.textContent = available.length > 0
      ? `Готово: ${summary.validFrameCount}/${summary.totalFrameCount} придатних кадрів · ${available.join(' / ')} · ${peaks.length} FFT-піків. ${micSettingsSummary}. F₀ не змінено — обери його після перегляду спектра.${stabilitySummary}`
      : `Немає стабільної оцінки F₀. FFT-піків: ${peaks.length}. ${micSettingsSummary}. Перевір сигнал і повтори запис.${stabilitySummary}`;
    if (processingStillEnabled) {
      captureStatus.textContent += ' Увага: частина обробки мікрофона залишилася увімкненою.';
    } else if (settingsUnknown) {
      captureStatus.textContent += ' Браузер не повідомив усі фактичні налаштування доріжки.';
    }
    captureStatus.classList.toggle('is-error', available.length === 0);
    trialStatus.textContent = available.length > 0
      ? stabilityMessages.length > 0
        ? 'Стабільні оцінки заповнено; нестабільні залишено порожніми. Перевір FFT і вручну обери основну частоту F₀.'
        : 'Стабільні оцінки заповнено медіанами кадрів. Перевір спектр і вручну обери основну частоту F₀.'
      : 'Немає стабільної оцінки. Ручний запис усе ще доступний після перегляду FFT.';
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
    captureMetadata: pendingCaptureMetadata,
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
    updateNextRepeat();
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
  input.addEventListener('change', updateNextRepeat);
}
for (const input of [trialModeInput, trialFactorInput, trialFactorValueInput, trialRepeatInput]) {
  input.addEventListener('change', () => discardPendingCaptureMetadata('змінено режим, фактор або номер повтору'));
}
for (const input of [trialYinInput, trialMpmInput, trialAutocorrelationInput, trialFftInput]) {
  input.addEventListener('input', () => discardPendingCaptureMetadata('оцінки або FFT змінено вручну'));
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
