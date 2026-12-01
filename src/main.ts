import './styles.css';
import { centsBetween, formatCents } from './core/cents';
import { formatRatio } from './core/ratios';
import { tuningProfiles } from './data/profiles';
import { detectPitchYin } from './audio/yin';

const profile = tuningProfiles[0]!;
const byId = <T extends HTMLElement>(id: string): T => {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing UI element: #${id}`);
  return element as T;
};

const profileSelect = byId<HTMLSelectElement>('profile-select');
const targetSelect = byId<HTMLSelectElement>('target-select');
const startButton = byId<HTMLButtonElement>('start-button');
const stopButton = byId<HTMLButtonElement>('stop-button');
const audioStatus = byId<HTMLSpanElement>('audio-status');
const measuredFrequency = byId<HTMLDivElement>('measured-frequency');
const measuredNote = byId<HTMLDivElement>('measured-note');
const centsValue = byId<HTMLElement>('cents-value');
const targetFrequency = byId<HTMLElement>('target-frequency');
const targetRatio = byId<HTMLElement>('target-ratio');
const referenceFrequency = byId<HTMLElement>('reference-frequency');
const meterNeedle = byId<HTMLDivElement>('meter-needle');
const errorMessage = byId<HTMLParagraphElement>('error-message');
const log = byId<HTMLDivElement>('measurement-log');

let audioContext: AudioContext | null = null;
let stream: MediaStream | null = null;
let analyser: AnalyserNode | null = null;
let animationFrame = 0;
let sampleBuffer: Float32Array | null = null;
let recentFrequencies: number[] = [];
let lastLogAt = 0;
let lastStableFrequency: number | null = null;

for (const item of profile.notes) {
  const option = document.createElement('option');
  option.value = item.id;
  option.textContent = `${item.label} · ${item.frequencyHz.toFixed(2)} Hz${item.isAlternative ? ' · альтернатива' : ''}`;
  targetSelect.append(option);
}

targetSelect.value = 'c4';
profileSelect.value = profile.id;
referenceFrequency.textContent = `${profile.referenceFrequencyHz} Hz`;

function selectedTarget() {
  return profile.notes.find((item) => item.id === targetSelect.value) ?? profile.notes[0]!;
}

function renderTarget() {
  const target = selectedTarget();
  targetFrequency.textContent = `${target.frequencyHz.toFixed(3)} Hz`;
  targetRatio.textContent = formatRatio(target.ratio);
}

function renderScale() {
  const table = byId<HTMLDivElement>('scale-table');
  table.replaceChildren();
  for (const item of profile.notes) {
    const row = document.createElement('button');
    row.type = 'button';
    row.className = `scale-row${item.id === targetSelect.value ? ' is-selected' : ''}`;
    row.dataset.noteId = item.id;
    const label = document.createElement('span');
    label.className = 'scale-note';
    label.textContent = item.label;
    const ratio = document.createElement('span');
    ratio.className = 'scale-ratio';
    ratio.textContent = formatRatio(item.ratio);
    const frequency = document.createElement('span');
    frequency.className = 'scale-frequency';
    frequency.textContent = `${item.frequencyHz.toFixed(2)} Hz`;
    row.append(label, ratio, frequency);
    row.addEventListener('click', () => {
      targetSelect.value = item.id;
      renderTarget();
      renderScale();
      renderPitch(lastStableFrequency);
    });
    table.append(row);
  }
}

function median(values: number[]): number {
  const ordered = [...values].sort((a, b) => a - b);
  return ordered[Math.floor(ordered.length / 2)] ?? 0;
}

function renderPitch(frequencyHz: number | null) {
  if (frequencyHz === null) {
    measuredFrequency.innerHTML = '—.— <small>Hz</small>';
    measuredNote.textContent = 'Очікування сигналу';
    centsValue.textContent = '—';
    meterNeedle.style.left = '50%';
    meterNeedle.classList.remove('needle-sharp', 'needle-flat');
    return;
  }

  const target = selectedTarget();
  const cents = centsBetween(frequencyHz, target.frequencyHz);
  measuredFrequency.innerHTML = `${frequencyHz.toFixed(2)} <small>Hz</small>`;
  measuredNote.textContent = `Ціль ${target.label} · ${target.frequencyHz.toFixed(2)} Hz`;
  centsValue.textContent = `${formatCents(cents)}¢`;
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
  pitch.textContent = `${frequencyHz.toFixed(2)} Hz`;
  const detail = document.createElement('span');
  detail.textContent = `${targetLabel} · ${formatCents(cents)}¢`;
  row.append(time, pitch, detail);
  log.prepend(row);
  while (log.children.length > 20) log.lastElementChild?.remove();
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
    recentFrequencies.push(estimate.frequencyHz);
    if (recentFrequencies.length > 5) recentFrequencies.shift();
    const smoothed = median(recentFrequencies);
    lastStableFrequency = smoothed;
    const target = selectedTarget();
    renderPitch(smoothed);
    addLog(smoothed, centsBetween(smoothed, target.frequencyHz), target.label);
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
  renderPitch(null);
  setStatus(false, 'Мікрофон вимкнено');
}

startButton.addEventListener('click', () => void startMicrophone());
stopButton.addEventListener('click', stopMicrophone);
targetSelect.addEventListener('change', () => {
  renderTarget();
  renderScale();
  renderPitch(lastStableFrequency);
});
byId<HTMLButtonElement>('clear-log').addEventListener('click', () => {
  log.replaceChildren();
  const empty = document.createElement('div');
  empty.className = 'log-empty';
  empty.textContent = 'Журнал очищено.';
  log.append(empty);
});
window.addEventListener('pagehide', stopMicrophone);

renderTarget();
renderScale();
renderPitch(null);
