import './bansax-lab.css';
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
const summaryCards = byId<HTMLElement>('summary-cards');
const trialRows = byId<HTMLTableSectionElement>('trial-rows');
const trialCount = byId<HTMLElement>('trial-count');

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
      trial.fftPeaks.map((peak) => `${formatHz(peak.frequencyHz)}${peak.levelDb === null ? '' : ':' + peak.levelDb + ' дБ'}`).join(' · ') || '—',
    ];
    for (const value of values) {
      const cell = document.createElement('td');
      cell.textContent = value;
      row.append(cell);
    }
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
  trialFundamentalInput.value = '';
  trialYinInput.value = '';
  trialMpmInput.value = '';
  trialAutocorrelationInput.value = '';
  trialFftInput.value = '';
  trialNotesInput.value = '';
  updateNextRepeat();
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
