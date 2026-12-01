import './styles.css';
import { centsBetween, formatCents } from './core/cents';
import { correctOctaveError, nearestEqualTemperedPitch } from './core/notes';
import { beatRateHz, nearestDegree } from './core/scale';
import type { TuningNote, TuningProfile } from './core/scale';
import { formatRatio } from './core/ratios';
import {
  DEFAULT_PROFILE_ID,
  DEFAULT_REFERENCE_A4_HZ,
  REFERENCE_PITCH_PRESETS,
  buildProfiles,
  profileDefinitions,
} from './data/profiles';
import { detectPitchYin } from './audio/yin';
import { TonePlayer } from './audio/tone';

const byId = <T extends HTMLElement>(id: string): T => {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing UI element: #${id}`);
  return element as T;
};

const profileSelect = byId<HTMLSelectElement>('profile-select');
const profileTitle = byId<HTMLElement>('profile-title');
const profileTag = byId<HTMLElement>('profile-tag');
const profileSource = byId<HTMLElement>('profile-source');
const targetSelect = byId<HTMLSelectElement>('target-select');
const targetMode = byId<HTMLElement>('target-mode');
const referenceSelect = byId<HTMLSelectElement>('reference-select');
const referenceCustom = byId<HTMLInputElement>('reference-custom');
const autoTargetInput = byId<HTMLInputElement>('auto-target');
const startButton = byId<HTMLButtonElement>('start-button');
const stopButton = byId<HTMLButtonElement>('stop-button');
const audioStatus = byId<HTMLSpanElement>('audio-status');
const measuredFrequency = byId<HTMLDivElement>('measured-frequency');
const measuredNote = byId<HTMLDivElement>('measured-note');
const detectedNote = byId<HTMLDivElement>('detected-note');
const centsValue = byId<HTMLElement>('cents-value');
const targetFrequency = byId<HTMLElement>('target-frequency');
const targetRatio = byId<HTMLElement>('target-ratio');
const tonicFrequency = byId<HTMLElement>('tonic-frequency');
const referenceFrequency = byId<HTMLElement>('reference-frequency');
const meterNeedle = byId<HTMLDivElement>('meter-needle');
const errorMessage = byId<HTMLParagraphElement>('error-message');
const log = byId<HTMLDivElement>('measurement-log');
const scaleTable = byId<HTMLDivElement>('scale-table');
const toneStatus = byId<HTMLElement>('tone-status');
const playTonicButton = byId<HTMLButtonElement>('play-tonic');
const playTargetButton = byId<HTMLButtonElement>('play-target');
const playBothButton = byId<HTMLButtonElement>('play-both');
const stopToneButton = byId<HTMLButtonElement>('stop-tone');

const tonePlayer = new TonePlayer();

let referenceA4Hz = DEFAULT_REFERENCE_A4_HZ;
let profiles: TuningProfile[] = buildProfiles(referenceA4Hz);
let activeProfileId = DEFAULT_PROFILE_ID;
let autoTarget = true;
let manualTargetId = 'c4';
let currentTarget: TuningNote = activeProfile().notes[0]!;
let lastPlayedTargetHz: number | null = null;

let audioContext: AudioContext | null = null;
let stream: MediaStream | null = null;
let analyser: AnalyserNode | null = null;
let animationFrame = 0;
let sampleBuffer: Float32Array | null = null;
let recentFrequencies: number[] = [];
let lastLogAt = 0;
let lastStableFrequency: number | null = null;
let lastValidAt = 0;
let octaveSuspectFrames = 0;

function activeProfile(): TuningProfile {
  return profiles.find((item) => item.id === activeProfileId) ?? profiles[0]!;
}

function selectedNote(): TuningNote {
  const profile = activeProfile();
  return profile.notes.find((item) => item.id === manualTargetId) ?? profile.notes[0]!;
}

function formatHz(frequencyHz: number, digits = 2): string {
  return frequencyHz.toFixed(digits);
}

function tagFor(profile: TuningProfile): string {
  if (profile.id.includes('chromatic')) return '12 ступенів';
  if (profile.id.includes('pythagorean')) return '3-limit';
  if (profile.id.includes('7-limit')) return '7-limit';
  return '5-limit';
}

/* ----- profile options ---------------------------------------------------- */

for (const definition of profileDefinitions) {
  const option = document.createElement('option');
  option.value = definition.id;
  option.textContent = definition.name;
  profileSelect.append(option);
}
profileSelect.value = activeProfileId;

for (const preset of REFERENCE_PITCH_PRESETS) {
  const option = document.createElement('option');
  option.value = String(preset);
  option.textContent = `${preset} Hz`;
  referenceSelect.append(option);
}
{
  const option = document.createElement('option');
  option.value = 'custom';
  option.textContent = 'Власна…';
  referenceSelect.append(option);
}
referenceSelect.value = String(DEFAULT_REFERENCE_A4_HZ);
referenceCustom.value = String(DEFAULT_REFERENCE_A4_HZ);

/* ----- rendering ---------------------------------------------------------- */

function renderProfileMeta() {
  const profile = activeProfile();
  profileTitle.textContent = profile.name;
  profileTag.textContent = tagFor(profile);
  profileSource.textContent = profile.source;
  targetFrequency.textContent = `${formatHz(currentTarget.frequencyHz, 3)} Hz`;
  targetRatio.textContent = formatRatio(currentTarget.ratio);
  tonicFrequency.textContent = `${formatHz(profile.tonicFrequencyHz, 2)} Hz`;
  referenceFrequency.textContent = `${formatHz(profile.referenceFrequencyHz, 1)} Hz`;
  targetMode.textContent = autoTarget ? 'авто' : 'вручну';
  targetMode.classList.toggle('is-auto', autoTarget);
}

function renderTargetOptions() {
  const profile = activeProfile();
  if (!profile.notes.some((item) => item.id === currentTarget.id)) {
    currentTarget = profile.notes[0]!;
    manualTargetId = currentTarget.id;
  }
  targetSelect.replaceChildren();
  for (const item of profile.notes) {
    const option = document.createElement('option');
    option.value = item.id;
    option.textContent = `${item.label} · ${formatHz(item.frequencyHz)} Hz${item.isAlternative ? ' · альтернатива' : ''}`;
    targetSelect.append(option);
  }
  targetSelect.value = currentTarget.id;
}

function syncTargetControls() {
  targetSelect.value = currentTarget.id;
  targetFrequency.textContent = `${formatHz(currentTarget.frequencyHz, 3)} Hz`;
  targetRatio.textContent = formatRatio(currentTarget.ratio);
  targetMode.textContent = autoTarget ? 'авто' : 'вручну';
  targetMode.classList.toggle('is-auto', autoTarget);
}

function renderScale() {
  const profile = activeProfile();
  scaleTable.replaceChildren();
  for (const item of profile.notes) {
    const row = document.createElement('button');
    row.type = 'button';
    row.className = `scale-row${item.id === currentTarget.id ? ' is-selected' : ''}`;
    row.dataset.noteId = item.id;

    const label = document.createElement('span');
    label.className = 'scale-note';
    label.textContent = item.label;

    const ratio = document.createElement('span');
    ratio.className = 'scale-ratio';
    ratio.textContent = formatRatio(item.ratio);

    const frequency = document.createElement('span');
    frequency.className = 'scale-frequency';
    frequency.textContent = `${formatHz(item.frequencyHz)} Hz`;

    const deviation = document.createElement('span');
    deviation.className = 'scale-deviation';
    deviation.textContent = `${formatCents(item.twelveTetDeviationCents)}¢`;
    deviation.title = 'Відхилення чистого інтервалу від рівномірно темперованого';

    row.append(label, ratio, frequency, deviation);
    row.addEventListener('click', () => {
      autoTarget = false;
      autoTargetInput.checked = false;
      manualTargetId = item.id;
      currentTarget = item;
      syncTargetControls();
      highlightScale();
      renderPitch(lastStableFrequency);
    });
    scaleTable.append(row);
  }
}

function highlightScale() {
  for (const row of scaleTable.querySelectorAll<HTMLElement>('.scale-row')) {
    row.classList.toggle('is-selected', row.dataset.noteId === currentTarget.id);
  }
}

function renderPitch(frequencyHz: number | null) {
  if (frequencyHz === null) {
    measuredFrequency.innerHTML = '—.— <small>Hz</small>';
    measuredNote.textContent = 'Очікування сигналу';
    measuredNote.classList.remove('is-out-of-profile');
    detectedNote.textContent = '';
    centsValue.textContent = '—';
    meterNeedle.style.left = '50%';
    meterNeedle.classList.remove('needle-sharp', 'needle-flat');
    return;
  }

  const profile = activeProfile();
  const match = autoTarget ? nearestDegree(profile.notes, frequencyHz) : null;
  const cents = match ? match.cents : centsBetween(frequencyHz, selectedNote().frequencyHz);
  const targetHz = match ? match.targetFrequencyHz : selectedNote().frequencyHz;
  if (match && match.note.id !== currentTarget.id) {
    currentTarget = match.note;
    syncTargetControls();
    highlightScale();
  }

  lastPlayedTargetHz = targetHz;
  const reference = currentTarget;
  const outOfProfile = match !== null && Math.abs(cents) > 50;
  measuredFrequency.innerHTML = `${formatHz(frequencyHz)} <small>Hz</small>`;
  const octaveNote =
    match && match.octaveShift !== 0
      ? ` · октава ${match.octaveShift > 0 ? '+' : ''}${match.octaveShift}`
      : '';
  measuredNote.textContent = outOfProfile
    ? `Поза профілем · найближчий ${reference.label} ${formatCents(cents)}¢`
    : `Ціль ${reference.label} · ${formatHz(targetHz, 3)} Hz${octaveNote}`;
  measuredNote.classList.toggle('is-out-of-profile', outOfProfile);
  centsValue.textContent = `${formatCents(cents)}¢`;

  const tempered = nearestEqualTemperedPitch(frequencyHz, profile.referenceFrequencyHz);
  detectedNote.textContent = `12-TET: ${tempered.label} ${formatCents(tempered.cents)}¢ · ${reference.label} ${formatCents(cents)}¢`;

  const bounded = Math.max(-50, Math.min(50, cents));
  meterNeedle.style.left = `${50 + bounded}%`;
  meterNeedle.classList.toggle('needle-sharp', cents > 3);
  meterNeedle.classList.toggle('needle-flat', cents < -3);
}

function addLog(frequencyHz: number, cents: number, targetLabel: string) {
  const now = Date.now();
  if (now - lastLogAt < 1800) return;
  lastLogAt = now;
  log.querySelector('.log-empty')?.remove();
  const row = document.createElement('div');
  row.className = 'log-row';
  const time = document.createElement('span');
  time.textContent = new Date(now).toLocaleTimeString('uk-UA', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const pitch = document.createElement('strong');
  pitch.textContent = `${formatHz(frequencyHz)} Hz`;
  const detail = document.createElement('span');
  detail.textContent = `${targetLabel} · ${formatCents(cents)}¢`;
  row.append(time, pitch, detail);
  log.prepend(row);
  while (log.children.length > 20) log.lastElementChild?.remove();
}

function renderAll() {
  const profile = activeProfile();
  currentTarget = profile.notes.find((item) => item.id === currentTarget.id) ?? profile.notes[0]!;
  manualTargetId = currentTarget.id;
  renderProfileMeta();
  renderTargetOptions();
  syncTargetControls();
  renderScale();
}

/* ----- reference pitch ---------------------------------------------------- */

function applyReference(referenceHz: number) {
  const previousId = currentTarget.id;
  referenceA4Hz = referenceHz;
  profiles = buildProfiles(referenceA4Hz);
  const profile = activeProfile();
  currentTarget = profile.notes.find((item) => item.id === previousId) ?? profile.notes[0]!;
  manualTargetId = currentTarget.id;
  stopTones();
  renderAll();
  renderPitch(lastStableFrequency);
}

referenceSelect.addEventListener('change', () => {
  const value = referenceSelect.value;
  if (value === 'custom') {
    referenceCustom.hidden = false;
    referenceCustom.focus();
    referenceCustom.select();
    return;
  }
  referenceCustom.hidden = true;
  applyReference(Number(value));
});

referenceCustom.addEventListener('change', () => {
  const value = Number(referenceCustom.value);
  if (!Number.isFinite(value) || value < 380 || value > 470) {
    referenceCustom.value = String(referenceA4Hz);
    return;
  }
  applyReference(value);
});

/* ----- profile and target selection -------------------------------------- */

profileSelect.addEventListener('change', () => {
  activeProfileId = profileSelect.value;
  currentTarget = activeProfile().notes[0]!;
  manualTargetId = currentTarget.id;
  stopTones();
  renderAll();
  renderPitch(lastStableFrequency);
});

targetSelect.addEventListener('change', () => {
  autoTarget = false;
  autoTargetInput.checked = false;
  manualTargetId = targetSelect.value;
  currentTarget = selectedNote();
  syncTargetControls();
  highlightScale();
  renderPitch(lastStableFrequency);
});

autoTargetInput.addEventListener('change', () => {
  autoTarget = autoTargetInput.checked;
  if (!autoTarget) manualTargetId = currentTarget.id;
  syncTargetControls();
  renderPitch(lastStableFrequency);
});

/* ----- reference tones ---------------------------------------------------- */

function describeTone(label: string, frequencies: number[]) {
  const beats =
    frequencies.length > 1 ? ` · биття ${beatRateHz(frequencies[0]!, frequencies[1]!).toFixed(2)} Hz` : '';
  toneStatus.textContent = `Грає: ${label}${beats}`;
  toneStatus.classList.add('is-playing');
}

function stopTones() {
  tonePlayer.stop();
  toneStatus.textContent = 'Тон вимкнено';
  toneStatus.classList.remove('is-playing');
}

function playTones(label: string, frequencies: number[]) {
  void tonePlayer.play(frequencies).then(() => describeTone(label, frequencies));
}

playTonicButton.addEventListener('click', () => {
  playTones('тоніка', [activeProfile().tonicFrequencyHz]);
});

playTargetButton.addEventListener('click', () => {
  playTones('ціль', [lastPlayedTargetHz ?? currentTarget.frequencyHz]);
});

playBothButton.addEventListener('click', () => {
  const tonic = activeProfile().tonicFrequencyHz;
  const target = lastPlayedTargetHz ?? currentTarget.frequencyHz;
  playTones('тоніка + ціль', [tonic, target]);
});

stopToneButton.addEventListener('click', stopTones);

/* ----- microphone --------------------------------------------------------- */

function median(values: number[]): number {
  const ordered = [...values].sort((a, b) => a - b);
  return ordered[Math.floor(ordered.length / 2)] ?? 0;
}

/** Keep the displayed pitch on the previous octave until the jump is confirmed. */
function stabilize(frequencyHz: number): number {
  if (lastStableFrequency === null) return frequencyHz;
  const folded = correctOctaveError(frequencyHz, lastStableFrequency, 45);
  if (folded === frequencyHz) {
    octaveSuspectFrames = 0;
    return frequencyHz;
  }
  octaveSuspectFrames += 1;
  return octaveSuspectFrames < 3 ? lastStableFrequency : folded;
}

function tick() {
  if (!analyser || !sampleBuffer || !audioContext) return;
  analyser.getFloatTimeDomainData(sampleBuffer);
  const estimate = detectPitchYin(sampleBuffer, audioContext.sampleRate, {
    minFrequencyHz: 65,
    maxFrequencyHz: 1000,
    threshold: 0.16,
  });

  if (estimate && estimate.periodicity >= 0.55) {
    recentFrequencies.push(stabilize(estimate.frequencyHz));
    if (recentFrequencies.length > 5) recentFrequencies.shift();
    const smoothed = median(recentFrequencies);
    lastStableFrequency = smoothed;
    lastValidAt = Date.now();
    renderPitch(smoothed);
    const match = autoTarget ? nearestDegree(activeProfile().notes, smoothed) : null;
    const note = match ? match.note : selectedNote();
    const cents = match ? match.cents : centsBetween(smoothed, note.frequencyHz);
    addLog(smoothed, cents, note.label);
  } else if (lastValidAt !== 0 && Date.now() - lastValidAt > 900) {
    lastValidAt = 0;
    renderPitch(null);
  }
  animationFrame = requestAnimationFrame(tick);
}

function setStatus(active: boolean, message: string) {
  audioStatus.textContent = message;
  audioStatus.classList.toggle('status-live', active);
  audioStatus.classList.toggle('status-idle', !active);
  startButton.disabled = active;
  stopButton.disabled = !active;
}

async function startMicrophone() {
  errorMessage.hidden = true;
  try {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Цей браузер не надає доступу до мікрофона. Відкрий сторінку через HTTPS або localhost у сучасному браузері.');
    }
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
    });
    audioContext = new AudioContext();
    await audioContext.resume();
    const source = audioContext.createMediaStreamSource(stream);
    analyser = audioContext.createAnalyser();
    analyser.fftSize = 4096;
    analyser.smoothingTimeConstant = 0;
    source.connect(analyser);
    sampleBuffer = new Float32Array(analyser.fftSize);
    recentFrequencies = [];
    lastStableFrequency = null;
    lastValidAt = 0;
    octaveSuspectFrames = 0;
    setStatus(true, 'Мікрофон активний');
    animationFrame = requestAnimationFrame(tick);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Не вдалося запустити мікрофон.';
    errorMessage.textContent = message;
    errorMessage.hidden = false;
    stopMicrophone();
  }
}

function stopMicrophone() {
  cancelAnimationFrame(animationFrame);
  stream?.getTracks().forEach((track) => track.stop());
  stream = null;
  analyser = null;
  sampleBuffer = null;
  if (audioContext) void audioContext.close();
  audioContext = null;
  recentFrequencies = [];
  lastStableFrequency = null;
  lastValidAt = 0;
  renderPitch(null);
  setStatus(false, 'Мікрофон вимкнено');
}

startButton.addEventListener('click', () => void startMicrophone());
stopButton.addEventListener('click', stopMicrophone);
byId<HTMLButtonElement>('clear-log').addEventListener('click', () => {
  log.replaceChildren();
  const empty = document.createElement('div');
  empty.className = 'log-empty';
  empty.textContent = 'Журнал очищено.';
  log.append(empty);
});
window.addEventListener('pagehide', () => {
  stopMicrophone();
  stopTones();
});

renderAll();
renderPitch(null);
