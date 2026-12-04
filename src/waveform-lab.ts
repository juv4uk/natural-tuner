/**
 * Лабораторія форм: графік висоти, кругова осцилограма, спектрограма.
 *
 * Три різні погляди на той самий звук, і всі три потрібні:
 *
 * - **графік висоти** — як рухалася висота в часі (глісандо, вібрато, стрибок);
 * - **кругова осцилограма** — форма одного періоду, тобто тембр;
 * - **спектрограма** — що змінювалося у спектрі: атака, биття, зсув гармонік.
 *
 * Ніщо з цього не є індикатором інтонації: для неї є циферблат і cents. Тут
 * показується те, чого циферблат показати не може.
 */
import { computeSpectrum } from './audio/spectrum';
import { detectPitchYin } from './audio/yin';
import { SpectrogramBuffer } from './core/spectrogram';
import { phaseLockedWaveform, removeDc, type Point, type Sample } from './prototypes/circular-waveform';

const byId = <T extends HTMLElement>(id: string): T => {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Не знайдено елемент #${id}`);
  return element as T;
};

const startButton = byId<HTMLButtonElement>('waveform-start');
const stopButton = byId<HTMLButtonElement>('waveform-stop');
const statusLine = byId<HTMLElement>('waveform-status');
const readout = byId<HTMLElement>('waveform-readout');
const traceCanvas = byId<HTMLCanvasElement>('trace-canvas');
const circleCanvas = byId<HTMLCanvasElement>('circle-canvas');
const spectrogramCanvas = byId<HTMLCanvasElement>('spectrogram-canvas');

const TRACE_WINDOW_MS = 6000;
const MAX_TRACE_POINTS = 600;
const SPECTROGRAM_FRAMES = 120;

interface TracePoint {
  tMs: number;
  frequencyHz: number;
  confidence: number;
}

const trace: TracePoint[] = [];
const spectrogram = new SpectrogramBuffer({ maxFrames: SPECTROGRAM_FRAMES });

let audioContext: AudioContext | null = null;
let stream: MediaStream | null = null;
let analyser: AnalyserNode | null = null;
let running = false;
let frameHandle = 0;

function setStatus(text: string): void {
  statusLine.textContent = text;
}

function drawTrace(): void {
  const context = traceCanvas.getContext('2d');
  if (!context) return;
  const { width, height } = traceCanvas;
  context.clearRect(0, 0, width, height);

  context.strokeStyle = '#21262d';
  context.lineWidth = 1;
  for (let line = 1; line < 4; line += 1) {
    const y = (height * line) / 4;
    context.beginPath();
    context.moveTo(0, y);
    context.lineTo(width, y);
    context.stroke();
  }

  if (trace.length < 2) {
    context.fillStyle = '#6e7681';
    context.font = '14px system-ui';
    context.textAlign = 'center';
    context.fillText('немає даних — увімкніть мікрофон', width / 2, height / 2);
    return;
  }

  const now = trace[trace.length - 1]!.tMs;
  const from = now - TRACE_WINDOW_MS;
  const visible = trace.filter((point) => point.tMs >= from);
  if (visible.length < 2) return;

  const frequencies = visible.map((point) => point.frequencyHz);
  const low = Math.min(...frequencies);
  const high = Math.max(...frequencies);
  // Мінімальний розмах, щоб стабільна нота не розтягувалася на весь екран
  // і не виглядала як хаос.
  const span = Math.max(high - low, 20);
  const middle = (low + high) / 2;

  context.strokeStyle = '#58a6ff';
  context.lineWidth = 2;
  context.beginPath();
  visible.forEach((point, index) => {
    const x = ((point.tMs - from) / TRACE_WINDOW_MS) * width;
    const y = height / 2 - ((point.frequencyHz - middle) / span) * height * 0.8;
    if (index === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  });
  context.stroke();

  context.fillStyle = '#8b949e';
  context.font = '12px system-ui';
  context.textAlign = 'left';
  context.fillText(`${(middle + span / 2).toFixed(1)} Гц`, 6, 14);
  context.fillText(`${(middle - span / 2).toFixed(1)} Гц`, 6, height - 6);
}

function drawCircle(points: Point[]): void {
  const context = circleCanvas.getContext('2d');
  if (!context) return;
  const { width, height } = circleCanvas;
  context.clearRect(0, 0, width, height);
  const cx = width / 2;
  const cy = height / 2;
  const radius = Math.min(width, height) * 0.42;

  context.strokeStyle = '#21262d';
  context.lineWidth = 1;
  context.beginPath();
  context.arc(cx, cy, radius * 0.6, 0, Math.PI * 2);
  context.stroke();

  if (points.length < 8) {
    context.fillStyle = '#6e7681';
    context.font = '14px system-ui';
    context.textAlign = 'center';
    context.fillText('немає циклу', cx, cy);
    return;
  }

  // Прототип віддає декартові точки в одиничному колі — лишається перенести
  // їх у центр полотна й помножити на радіус.
  context.strokeStyle = '#7ee787';
  context.lineWidth = 2;
  context.beginPath();
  points.forEach((point, index) => {
    const x = cx + point.x * radius;
    const y = cy + point.y * radius;
    if (index === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  });
  context.stroke();
}

function drawSpectrogram(): void {
  const context = spectrogramCanvas.getContext('2d');
  if (!context) return;
  const { width, height } = spectrogramCanvas;
  context.clearRect(0, 0, width, height);

  const image = spectrogram.render({ columns: width, rows: height, minHz: 60, maxHz: 4000 });
  if (image.cells.length === 0) {
    context.fillStyle = '#6e7681';
    context.font = '14px system-ui';
    context.textAlign = 'center';
    context.fillText('немає спектра', width / 2, height / 2);
    return;
  }

  const pixels = context.createImageData(width, height);
  for (const cell of image.cells) {
    // Рядок 0 — найнижча частота, а полотно малює згори: перевертаємо.
    const y = height - 1 - cell.row;
    const index = (y * width + cell.column) * 4;
    const level = cell.level;
    pixels.data[index] = Math.round(20 + level * 200);
    pixels.data[index + 1] = Math.round(30 + level * 180);
    pixels.data[index + 2] = Math.round(60 + level * 195);
    pixels.data[index + 3] = 255;
  }
  context.putImageData(pixels, 0, 0);
}

function loop(): void {
  if (!running || !analyser) return;
  const samples = new Float32Array(analyser.fftSize);
  analyser.getFloatTimeDomainData(samples);
  const sampleRate = audioContext?.sampleRate ?? 48000;
  const tMs = performance.now();

  const estimate = detectPitchYin(samples, sampleRate, { minFrequencyHz: 60, maxFrequencyHz: 2000 });
  if (estimate) {
    trace.push({ tMs, frequencyHz: estimate.frequencyHz, confidence: estimate.periodicity ?? 0 });
    if (trace.length > MAX_TRACE_POINTS) trace.shift();
    // Прототип працює з {t, value}, а не з сирим Float32Array.
    const secondsPerSample = 1 / sampleRate;
    const raw: Sample[] = Array.from(samples, (value, index) => ({ t: index * secondsPerSample, value }));
    drawCircle(phaseLockedWaveform(removeDc(raw), estimate.frequencyHz));
    readout.textContent = `${estimate.frequencyHz.toFixed(2)} Гц`;
  } else {
    drawCircle([]);
    readout.textContent = 'сигналу немає';
  }

  const spectrum = computeSpectrum(samples, sampleRate, { maxSize: 2048 });
  if (spectrum) {
    spectrogram.push({ tMs, binHz: spectrum.binHz, magnitudes: [...spectrum.magnitudes] });
  }

  drawTrace();
  drawSpectrogram();
  frameHandle = requestAnimationFrame(loop);
}

async function start(): Promise<void> {
  if (running) return;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false } });
  } catch {
    setStatus('Мікрофон недоступний. Потрібен HTTPS або localhost і дозвіл браузера.');
    return;
  }
  audioContext = new AudioContext();
  await audioContext.resume();
  analyser = audioContext.createAnalyser();
  analyser.fftSize = 2048;
  analyser.smoothingTimeConstant = 0;
  audioContext.createMediaStreamSource(stream).connect(analyser);
  running = true;
  setStatus('Слухаю. Показ оновлюється щокадру.');
  startButton.disabled = true;
  stopButton.disabled = false;
  frameHandle = requestAnimationFrame(loop);
}

function stop(): void {
  running = false;
  cancelAnimationFrame(frameHandle);
  stream?.getTracks().forEach((track) => track.stop());
  void audioContext?.close();
  audioContext = null;
  analyser = null;
  stream = null;
  startButton.disabled = false;
  stopButton.disabled = true;
  setStatus('Зупинено.');
}

startButton.addEventListener('click', () => void start());
stopButton.addEventListener('click', stop);

// Перший малюнок, щоб панелі не були порожнім прямокутником до старту.
drawTrace();
drawCircle([]);
drawSpectrogram();
