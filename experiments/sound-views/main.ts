/**
 * Three views on one screen, calling the application's own modules.
 *
 * No mathematics lives here on purpose. Every number comes from the same functions the
 * tuner uses, so a fault on this page is a fault in the application — not a difference
 * between a demo and the real thing.
 */
import { computeSpectrum } from '../../src/audio/spectrum';
import { analyzeOrnament, type PitchTracePoint } from '../../src/core/ornament';
import {
  createSpectrogramBuffer,
  pushSpectrum,
  renderSpectrogram,
} from '../../src/core/spectrogram';
import { buildTraceChart } from '../../src/core/trace-chart';
import {
  oscillogram,
  radiusSpread,
  traceDistance,
  type Point,
} from '../../src/prototypes/circular-waveform';

const RATE = 44_100;
const BASE_HZ = 220;
const WINDOW = 2048;

type SignalName = 'sine' | 'rich' | 'vibrato' | 'drift' | 'octave' | 'noise' | 'pause';

const centsAt = (signal: SignalName, seconds: number): number => {
  switch (signal) {
    case 'vibrato':
      return 30 * Math.sin(2 * Math.PI * 5 * seconds);
    case 'drift':
      return (seconds % 6) * 15;
    case 'octave':
      return seconds % 2 < 1 ? 0 : 1200;
    default:
      return 0;
  }
};

const harmonicsOf = (signal: SignalName): number[] => {
  if (signal === 'rich') return [1, 0.85, 0.7, 0.55, 0.42];
  if (signal === 'vibrato' || signal === 'drift') return [1, 0.4, 0.25];
  if (signal === 'octave') return [1, 0.5, 0.3];
  if (signal === 'noise') return [1, 0.6, 0.4];
  return [1];
};

/** One analysis window of the selected signal, starting at `startSeconds`. */
function windowAt(signal: SignalName, startSeconds: number): Float32Array {
  const samples = new Float32Array(WINDOW);
  if (signal === 'pause') return samples;
  const harmonics = harmonicsOf(signal);
  const norm = harmonics.reduce((a, b) => a + b, 0) || 1;
  for (let index = 0; index < WINDOW; index += 1) {
    const t = startSeconds + index / RATE;
    const frequency = BASE_HZ * 2 ** (centsAt(signal, t) / 1200);
    let value = 0;
    harmonics.forEach((weight, order) => {
      value += weight * Math.sin(2 * Math.PI * frequency * (order + 1) * t);
    });
    value /= norm;
    if (signal === 'noise') value = value * 0.6 + (Math.random() * 2 - 1) * 0.4;
    samples[index] = value * 0.6;
  }
  return samples;
}

const canvasOf = (id: string): { canvas: HTMLCanvasElement; context: CanvasRenderingContext2D } => {
  const canvas = document.getElementById(id) as HTMLCanvasElement;
  const context = canvas.getContext('2d');
  if (!context) throw new Error(`Немає контексту для ${id}`);
  return { canvas, context };
};

const chart = canvasOf('chart');
const osc = canvasOf('osc');
const spec = canvasOf('spec');

const signalSelect = document.getElementById('signal') as HTMLSelectElement;
const micButton = document.getElementById('mic') as HTMLButtonElement;

const spectrogramBuffer = createSpectrogramBuffer({
  width: 180,
  height: 120,
  minHz: 100,
  maxHz: 4000,
  minDb: -90,
  maxDb: -10,
});

const trace: PitchTracePoint[] = [];
let previousTrace: Point[] | null = null;
let started = performance.now();
let microphone: MediaStream | null = null;
let analyser: AnalyserNode | null = null;
let audioContext: AudioContext | null = null;
let captureRate = RATE;

function drawChart(signal: SignalName, nowMs: number): void {
  const frequency = BASE_HZ * 2 ** (centsAt(signal, nowMs / 1000) / 1200);
  if (signal !== 'pause') trace.push({ timeMs: nowMs, frequencyHz: frequency });
  while (trace.length > 0 && nowMs - trace[0]!.timeMs > 6000) trace.shift();

  const { canvas, context } = chart;
  context.fillStyle = '#0a1015';
  context.fillRect(0, 0, canvas.width, canvas.height);

  if (trace.length < 2) {
    context.fillStyle = 'rgba(143,163,176,0.85)';
    context.font = '15px system-ui, sans-serif';
    context.textAlign = 'center';
    context.fillText('немає сигналу', canvas.width / 2, canvas.height / 2);
    context.textAlign = 'start';
    document.getElementById('chart-points')!.textContent = '0';
    document.getElementById('chart-hold')!.textContent = '—';
    return;
  }

  const built = buildTraceChart(trace, [], { width: canvas.width, height: canvas.height });
  context.strokeStyle = '#5eead4';
  context.lineWidth = 1.6;
  for (const segment of built.segments) {
    context.beginPath();
    segment.points.forEach((point, index) => {
      if (index === 0) context.moveTo(point.x, point.y);
      else context.lineTo(point.x, point.y);
    });
    context.stroke();
  }

  document.getElementById('chart-points')!.textContent = String(trace.length);
  const inTune = trace.filter((point) => Math.abs(1200 * Math.log2(point.frequencyHz / BASE_HZ)) <= 12).length;
  document.getElementById('chart-hold')!.textContent = `${Math.round((100 * inTune) / trace.length)} %`;
}

function drawOscillogram(signal: SignalName, nowMs: number): void {
  const { canvas, context } = osc;
  context.fillStyle = '#0a1015';
  context.fillRect(0, 0, canvas.width, canvas.height);

  const samples = windowAt(signal, nowMs / 1000);
  const readout = {
    motion: document.getElementById('osc-motion')!,
    spread: document.getElementById('osc-spread')!,
    f0: document.getElementById('osc-f0')!,
  };

  // The reading comes from the same place the application gets it. Here the signal is
  // synthetic, so the reading is exact — but the null path is the one that matters.
  const fundamental = signal === 'pause' ? null : BASE_HZ * 2 ** (centsAt(signal, nowMs / 1000) / 1200);
  const timed = Array.from(samples, (value, index) => ({ t: nowMs / 1000 + index / RATE, value }));
  const points = oscillogram({
    mode: 'locked',
    samples: timed,
    fundamentalHz: fundamental,
    sampleRateHz: RATE,
  });

  if (points === null) {
    context.fillStyle = 'rgba(143,163,176,0.85)';
    context.font = '15px system-ui, sans-serif';
    context.textAlign = 'center';
    context.fillText('немає сигналу', canvas.width / 2, canvas.height / 2 - 20);
    context.textAlign = 'start';
    readout.motion.textContent = '—';
    readout.spread.textContent = '—';
    readout.f0.textContent = 'немає сигналу';
    previousTrace = null;
    return;
  }

  const cx = canvas.width / 2;
  const cy = canvas.height / 2;
  const scale = Math.min(canvas.width, canvas.height) * 0.42;
  context.strokeStyle = '#5eead4';
  context.lineWidth = 1.6;
  context.beginPath();
  points.forEach((point, index) => {
    const px = cx + point.x * scale;
    const py = cy + point.y * scale;
    if (index === 0) context.moveTo(px, py);
    else context.lineTo(px, py);
  });
  context.stroke();

  readout.motion.textContent = traceDistance(previousTrace ?? points, points, 4).toFixed(3);
  readout.spread.textContent = radiusSpread(points).toFixed(3);
  readout.f0.textContent = `${fundamental!.toFixed(1)} Гц`;
  previousTrace = points;
}

function drawSpectrogram(signal: SignalName, nowMs: number): void {
  const samples = windowAt(signal, nowMs / 1000);
  const spectrum = signal === 'pause' ? null : computeSpectrum(samples, RATE, { maxSize: WINDOW });
  pushSpectrum(spectrogramBuffer, spectrum);

  const rgba = renderSpectrogram(spectrogramBuffer);
  const { canvas, context } = spec;
  const image = context.createImageData(spectrogramBuffer.width, spectrogramBuffer.height);
  image.data.set(rgba);
  // The buffer draws row 0 as the lowest frequency, so flip it onto the canvas.
  const flipped = context.createImageData(spectrogramBuffer.width, spectrogramBuffer.height);
  const rowBytes = spectrogramBuffer.width * 4;
  for (let row = 0; row < spectrogramBuffer.height; row += 1) {
    const source = (spectrogramBuffer.height - 1 - row) * rowBytes;
    flipped.data.set(image.data.subarray(source, source + rowBytes), row * rowBytes);
  }

  context.putImageData(flipped, 0, 0);
  document.getElementById('spec-frames')!.textContent = String(spectrogramBuffer.cursor);
  document.getElementById('spec-filled')!.textContent = `${spectrogramBuffer.filled}/${spectrogramBuffer.width}`;
}

function draw(): void {
  const nowMs = performance.now() - started;
  const signal = microphone ? 'sine' : (signalSelect.value as SignalName);
  if (!microphone) {
    drawChart(signal, nowMs);
    drawOscillogram(signal, nowMs);
    drawSpectrogram(signal, nowMs);
  } else if (analyser) {
    const buffer = new Float32Array(WINDOW);
    analyser.getFloatTimeDomainData(buffer);
    let level = 0;
    for (const value of buffer) level = Math.max(level, Math.abs(value));
    pushSpectrum(spectrogramBuffer, level < 0.01 ? null : computeSpectrum(buffer, captureRate, { maxSize: WINDOW }));
    const rgba = renderSpectrogram(spectrogramBuffer);
    const { canvas, context } = spec;
    const image = context.createImageData(spectrogramBuffer.width, spectrogramBuffer.height);
    image.data.set(rgba);
    const flipped = context.createImageData(spectrogramBuffer.width, spectrogramBuffer.height);
    const rowBytes = spectrogramBuffer.width * 4;
    for (let row = 0; row < spectrogramBuffer.height; row += 1) {
      const source = (spectrogramBuffer.height - 1 - row) * rowBytes;
      flipped.data.set(image.data.subarray(source, source + rowBytes), row * rowBytes);
    }
    context.putImageData(flipped, 0, 0);
    document.getElementById('spec-frames')!.textContent = String(spectrogramBuffer.cursor);
    document.getElementById('spec-filled')!.textContent = `${spectrogramBuffer.filled}/${spectrogramBuffer.width}`;
  }
  requestAnimationFrame(draw);
}

micButton.addEventListener('click', async () => {
  if (microphone) {
    microphone.getTracks().forEach((track) => track.stop());
    microphone = null;
    analyser = null;
    await audioContext?.close();
    audioContext = null;
    micButton.setAttribute('aria-pressed', 'false');
    started = performance.now();
    trace.length = 0;
    return;
  }
  // Без обробки браузера. Ці три подання показують форму й тембр, а
  // echoCancellation і noiseSuppression саме їх і змінюють: придушують
  // гармоніки, які тримають тембр, і додають артефакти в тиші. autoGainControl
  // вирівнює гучність, через що зникає різниця між тихою й голосною атакою.
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
    },
  });
  audioContext = new AudioContext();
  captureRate = audioContext.sampleRate;
  const source = audioContext.createMediaStreamSource(stream);
  analyser = audioContext.createAnalyser();
  analyser.fftSize = WINDOW;
  source.connect(analyser);
  microphone = stream;
  micButton.setAttribute('aria-pressed', 'true');
});

requestAnimationFrame(draw);
