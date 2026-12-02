import './raga-practice.css';
import { SequenceTonePlayer } from './audio/sequence-player';
import { TonePlayer } from './audio/tone';
import { buildDrone, type DroneCompanion } from './core/drone';
import { resolveRagaSequence, type RagaSequenceKind, type RagaSequenceStep } from './core/raga-sequence';
import { buildProfile, type SaSource, type TuningProfile } from './core/scale';
import { DEFAULT_REFERENCE_A4_HZ } from './data/profiles';
import { ragaProfiles } from './data/ragas';

function byId<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error('Не знайдено елемент інтерфейсу #' + id);
  return element as T;
}

const ragaSelect = byId<HTMLSelectElement>('raga-select');
const saInput = byId<HTMLInputElement>('sa-frequency');
const saSourceBadge = byId<HTMLElement>('sa-source-badge');
const durationSelect = byId<HTMLSelectElement>('note-duration');
const thaatElement = byId<HTMLElement>('raga-thaat');
const nameElement = byId<HTMLElement>('raga-name');
const descriptionElement = byId<HTMLElement>('raga-description');
const vaadiElement = byId<HTMLElement>('raga-vaadi');
const samvadiElement = byId<HTMLElement>('raga-samvadi');
const timeElement = byId<HTMLElement>('raga-time');
const confidenceElement = byId<HTMLElement>('raga-confidence');
const sourceElement = byId<HTMLElement>('raga-source');
const saReadout = byId<HTMLElement>('sa-readout');
const sequenceList = byId<HTMLOListElement>('sequence-steps');
const playbackStatus = byId<HTMLElement>('playback-status');
const playArohaButton = byId<HTMLButtonElement>('play-aroha');
const playAvarohaButton = byId<HTMLButtonElement>('play-avaroha');
const playPakadButton = byId<HTMLButtonElement>('play-pakad');
const stopButton = byId<HTMLButtonElement>('stop-sequence');
const droneCompanionSelect = byId<HTMLSelectElement>('drone-companion');
const droneUpperSaCheckbox = byId<HTMLInputElement>('drone-upper-sa');
const startDroneButton = byId<HTMLButtonElement>('start-drone');
const stopDroneButton = byId<HTMLButtonElement>('stop-drone');
const droneStatus = byId<HTMLElement>('drone-status');

const player = new SequenceTonePlayer();
const dronePlayer = new TonePlayer();
let droneRequest = 0;
let droneStarting = false;
let currentProfile: TuningProfile | null = null;
let currentSequence: RagaSequenceStep[] = [];
let currentKind: RagaSequenceKind = 'aroha';
let currentSaSource: Exclude<SaSource, 'a4-anchor'> = 'manual';

function selectedDefinition() {
  return ragaProfiles.find((profile) => profile.id === ragaSelect.value) ?? ragaProfiles[0]!;
}

function roleLabel(role: RagaSequenceStep['role']): string {
  return role === 'vaadi' ? 'Ваді · опорний ступінь'
    : role === 'samvadi' ? 'Самваді · консонантний ступінь'
    : '';
}

function makeEmptySequence(message: string): void {
  const item = document.createElement('li');
  item.className = 'empty-sequence';
  item.textContent = message;
  sequenceList.replaceChildren(item);
}

function renderSequence(steps: readonly RagaSequenceStep[], activeIndex = -1): void {
  const items = steps.map((step) => {
    const item = document.createElement('li');
    item.className = 'sequence-step';
    if (step.index === activeIndex) item.classList.add('is-active');
    if (step.index === activeIndex) item.setAttribute('aria-current', 'step');

    const index = document.createElement('span');
    index.className = 'sequence-index';
    index.textContent = String(step.index + 1).padStart(2, '0');

    const swara = document.createElement('strong');
    swara.className = 'sequence-swara';
    swara.textContent = step.swara;

    const label = document.createElement('span');
    label.className = 'sequence-label';
    label.textContent = step.label;

    const ratio = document.createElement('span');
    ratio.className = 'sequence-ratio';
    ratio.textContent = step.ratio.numerator + '/' + step.ratio.denominator;

    const frequency = document.createElement('span');
    frequency.className = 'sequence-frequency';
    frequency.textContent = step.frequencyHz.toFixed(2) + ' Гц';

    item.append(index, swara, label, ratio, frequency);

    const role = roleLabel(step.role);
    if (role) {
      const roleElement = document.createElement('span');
      roleElement.className = 'sequence-role';
      roleElement.textContent = role;
      item.append(roleElement);
    }
    return item;
  });
  sequenceList.replaceChildren(...items);
}

function setButtonsPlaying(playing: boolean): void {
  playArohaButton.disabled = playing || currentProfile === null;
  playAvarohaButton.disabled = playing || currentProfile === null;
  playPakadButton.disabled = playing || currentProfile === null || !selectedDefinition().raga?.pakad;
  stopButton.disabled = !playing;
}

function setDroneButtons(active: boolean): void {
  startDroneButton.disabled = currentProfile === null || active;
  stopDroneButton.disabled = !active;
}

function stopDrone(message = 'Дрон зупинено.'): void {
  droneRequest += 1;
  droneStarting = false;
  dronePlayer.stop();
  setDroneButtons(false);
  droneStatus.className = 'drone-status';
  droneStatus.textContent = message;
}

async function startDrone(): Promise<void> {
  if (!currentProfile) return;

  const request = ++droneRequest;
  droneStarting = true;
  const companion = droneCompanionSelect.value as DroneCompanion;
  const tones = buildDrone(currentProfile, {
    companion,
    upperSa: droneUpperSaCheckbox.checked,
  });

  // Stop remains available while AudioContext.resume() is pending.
  setDroneButtons(true);
  droneStatus.className = 'drone-status';
  droneStatus.textContent = 'Готується безперервний дрон від вашої Sa…';

  try {
    await dronePlayer.play(tones.map((tone) => tone.frequencyHz), { gain: 0.055 });
    if (request !== droneRequest) return;
    droneStarting = false;

    const active = dronePlayer.isPlaying;
    setDroneButtons(active);
    droneStatus.className = active ? 'drone-status is-playing' : 'drone-status';
    if (!active) {
      droneStatus.textContent = 'Дрон не запущено.';
      return;
    }

    const companionLabel = companion === 'pa' ? 'Па (3:2)'
      : companion === 'ma' ? 'Ма (4:3)'
      : 'без супутнього ступеня';
    const upperLabel = droneUpperSaCheckbox.checked ? ' · верхня Sa (2:1)' : '';
    droneStatus.textContent = 'Звучить: Са · ' + companionLabel + upperLabel +
      '. Грайте на інструменті поверх опори.';
  } catch (error) {
    if (request !== droneRequest) return;
    droneStarting = false;
    dronePlayer.stop();
    setDroneButtons(false);
    droneStatus.className = 'drone-status is-error';
    droneStatus.textContent = 'Не вдалося запустити дрон: ' +
      (error instanceof Error ? error.message : 'невідома помилка.');
  }
}

function renderMetadata(): void {
  const definition = selectedDefinition();
  thaatElement.textContent = 'Тгат ' + (definition.raga?.thaat ?? '—');
  nameElement.textContent = definition.name;
  descriptionElement.textContent = definition.description;
  vaadiElement.textContent = definition.raga?.vaadi ?? '—';
  samvadiElement.textContent = definition.raga?.samvadi ?? '—';
  timeElement.textContent = definition.raga?.time ?? '—';
  confidenceElement.textContent = definition.raga?.confidence ?? '';
  sourceElement.textContent = 'Джерело профілю: ' + definition.source;
}

function updateProfile(): void {
  player.stop();
  stopDrone('Sa або раґу змінено — дрон зупинено.');
  setButtonsPlaying(false);
  const raw = saInput.value.trim();
  const saFrequencyHz = raw === '' ? Number.NaN : Number(raw);

  if (!Number.isFinite(saFrequencyHz) || saFrequencyHz < 50 || saFrequencyHz > 1_000) {
    currentProfile = null;
    setDroneButtons(false);
    currentSequence = [];
    saReadout.textContent = 'Sa не задана';
    saSourceBadge.textContent = 'не задано';
    playbackStatus.className = 'playback-status';
    playbackStatus.textContent = 'Уведіть фактично обрану Sa (50–1000 Гц). A4 не підставляється замість Sa.';
    makeEmptySequence('Уведіть Sa, щоб побачити точні частоти ступенів.');
    setButtonsPlaying(false);
    return;
  }

  const definition = selectedDefinition();
  currentProfile = buildProfile(definition, DEFAULT_REFERENCE_A4_HZ, {
    saFrequencyHz,
    saSource: currentSaSource,
  });
  setDroneButtons(false);
  saReadout.textContent = 'Sa = ' + saFrequencyHz.toFixed(2) + ' Гц';
  saSourceBadge.textContent = currentSaSource === 'measured' ? 'виміряно в тюнері'
    : currentSaSource === 'imported' ? 'перенесено з імпорту'
    : 'введено вручну';
  playbackStatus.className = 'playback-status';
  playbackStatus.textContent = 'Sa прийнята для цієї вправи. Оберіть ароху, авароху або pakad.';
  try {
    currentSequence = resolveRagaSequence(currentProfile, currentKind);
  } catch {
    // A phrase such as pakad may be absent in the newly selected raga.
    // Fall back to its aroha instead of leaving a valid raga visually empty.
    currentKind = 'aroha';
    try {
      currentSequence = resolveRagaSequence(currentProfile, currentKind);
    } catch {
      currentSequence = [];
    }
  }
  if (currentSequence.length > 0) renderSequence(currentSequence);
  else makeEmptySequence('Для цього профілю ще не задано послідовність.');
  setButtonsPlaying(false);
}

function showStep(index: number, step: RagaSequenceStep, total: number): void {
  renderSequence(currentSequence, index);
  playbackStatus.className = 'playback-status is-playing';
  playbackStatus.textContent =
    'Нота ' + (index + 1) + '/' + total + ' · ' + step.swara + ' · ' +
    step.label + ' · ' + step.frequencyHz.toFixed(2) + ' Гц';
}

async function playSequence(kind: RagaSequenceKind): Promise<void> {
  if (!currentProfile) {
    updateProfile();
    if (!currentProfile) return;
  }

  try {
    currentKind = kind;
    currentSequence = resolveRagaSequence(currentProfile, kind);
    renderSequence(currentSequence);
    const title = kind === 'aroha' ? 'Ароха ↑'
      : kind === 'avaroha' ? 'Авароха ↓'
      : 'Pakad';

    playbackStatus.className = 'playback-status is-playing';
    playbackStatus.textContent = 'Готується відтворення: ' + title;
    setButtonsPlaying(true);

    const started = await player.play(
      currentSequence,
      {
        secondsPerNote: Number(durationSelect.value),
        gain: 0.12,
        onStep: (index) => {
          const step = currentSequence[index];
          if (step) showStep(index, step, currentSequence.length);
        },
        onComplete: () => {
          renderSequence(currentSequence);
          playbackStatus.className = 'playback-status';
          playbackStatus.textContent = title + ' завершено. Повторіть разом із інструментом.';
          setButtonsPlaying(false);
        },
      },
    );

    if (!started) {
      playbackStatus.className = 'playback-status';
      playbackStatus.textContent = 'Відтворення скасовано.';
      setButtonsPlaying(false);
      return;
    }
    setButtonsPlaying(true);
  } catch (error) {
    player.stop();
    const message = error instanceof Error ? error.message : 'Невідома помилка відтворення.';
    playbackStatus.className = 'playback-status is-error';
    playbackStatus.textContent = 'Не вдалося відтворити: ' + message;
    setButtonsPlaying(false);
  }
}

ragaProfiles.forEach((definition) => {
  const option = document.createElement('option');
  option.value = definition.id;
  option.textContent = definition.name;
  ragaSelect.append(option);
});

function restoreUrlState(): void {
  const url = new URL(window.location.href);
  const requestedRaga = url.searchParams.get('raga');
  if (requestedRaga && ragaProfiles.some((profile) => profile.id === requestedRaga)) {
    ragaSelect.value = requestedRaga;
  }
  const requestedSa = url.searchParams.get('sa');
  const requestedSource = url.searchParams.get('sa-source');
  if (requestedSource === 'measured' || requestedSource === 'imported' || requestedSource === 'manual') {
    currentSaSource = requestedSource;
  }
  if (requestedSa !== null) {
    const parsedSa = Number(requestedSa);
    if (Number.isFinite(parsedSa) && parsedSa >= 50 && parsedSa <= 1_000) {
      saInput.value = String(parsedSa);
    }
  }
}

function syncUrlState(): void {
  const url = new URL(window.location.href);
  url.searchParams.set('raga', ragaSelect.value);
  const rawSa = saInput.value.trim();
  const parsedSa = rawSa === '' ? Number.NaN : Number(rawSa);
  if (Number.isFinite(parsedSa) && parsedSa >= 50 && parsedSa <= 1_000) {
    url.searchParams.set('sa', rawSa);
  } else {
    url.searchParams.delete('sa');
    url.searchParams.delete('sa-source');
  }
  if (Number.isFinite(parsedSa) && parsedSa >= 50 && parsedSa <= 1_000) {
    url.searchParams.set('sa-source', currentSaSource);
  }
  window.history.replaceState(null, '', url);
}

function registerPwa(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator) || !window.isSecureContext) return;
  const baseUrl = new URL(import.meta.env.BASE_URL, window.location.origin);
  const workerUrl = new URL('service-worker.js', baseUrl);
  navigator.serviceWorker.register(workerUrl, { scope: baseUrl.pathname }).catch((error: unknown) => {
    console.warn('Не вдалося зареєструвати офлайн-кеш Natural Tuner.', error);
  });
}

ragaSelect.value = ragaProfiles[0]!.id;
restoreUrlState();
renderMetadata();
updateProfile();
registerPwa();

ragaSelect.addEventListener('change', () => {
  renderMetadata();
  updateProfile();
  syncUrlState();
});
saInput.addEventListener('input', () => {
  currentSaSource = 'manual';
  updateProfile();
  syncUrlState();
});
playArohaButton.addEventListener('click', () => void playSequence('aroha'));
playAvarohaButton.addEventListener('click', () => void playSequence('avaroha'));
playPakadButton.addEventListener('click', () => void playSequence('pakad'));
stopButton.addEventListener('click', () => {
  player.stop();
  renderSequence(currentSequence);
  playbackStatus.className = 'playback-status';
  playbackStatus.textContent = 'Відтворення зупинено.';
  setButtonsPlaying(false);
});
startDroneButton.addEventListener('click', () => void startDrone());
stopDroneButton.addEventListener('click', () => stopDrone());
droneCompanionSelect.addEventListener('change', () => {
  if (droneStarting || dronePlayer.isPlaying) stopDrone('Супутній тон змінено — запустіть дрон знову.');
});
droneUpperSaCheckbox.addEventListener('change', () => {
  if (droneStarting || dronePlayer.isPlaying) stopDrone('Налаштування верхньої Sa змінено — запустіть дрон знову.');
});
window.addEventListener('pagehide', () => {
  player.stop();
  stopDrone();
});
