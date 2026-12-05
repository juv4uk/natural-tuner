import { describe, expect, it, vi } from 'vitest';
import { computeSpectrum } from '../src/audio/spectrum';
import {
  SpectrogramHistory,
  drawCircularOscillogram,
  drawSpectrumAnalyzer,
  pcmSamplingStride,
  profileFrequencyGuides,
  spectrumAnalyzerXForFrequency,
  spectrumAnalyzerYForDb,
  spectrumMagnitudeToDb,
  spectrogramYForFrequency,
  removePcmDcOffset,
  timedSamplesFromPcm,
} from '../src/ui/live-audio-visualizations';
import { rowForFrequency } from '../src/core/spectrogram';
import {
  normalisePeak,
  phaseLockedWaveform,
  removeDc,
  traceDistance,
} from '../src/core/circular-waveform';

const SAMPLE_RATE = 48_000;
const FFT_SIZE = 8_192;

function tone(frequencyHz: number, amplitude = 0.5): Float32Array {
  const samples = new Float32Array(FFT_SIZE);
  for (let index = 0; index < samples.length; index += 1) {
    samples[index] = amplitude * Math.sin((2 * Math.PI * frequencyHz * index) / SAMPLE_RATE);
  }
  return samples;
}

describe('live PCM preparation', () => {
  it('removes a constant DC offset before the FFT path', () => {
    const samples = new Float32Array(2_000);
    for (let index = 0; index < samples.length; index += 1) {
      samples[index] = 0.25 + 0.5 * Math.sin((2 * Math.PI * 440 * index) / 16_000);
    }
    const centred = removePcmDcOffset(samples);
    const mean = centred.reduce((sum, value) => sum + value, 0) / centred.length;
    expect(mean).toBeCloseTo(0, 6);
    expect(centred.some((value) => Math.abs(value) > 0.1)).toBe(true);
  });

  it('keeps DC offset out of the low FFT bins for a 440 Hz tone', () => {
    const sampleRate = 48_000;
    const samples = Float32Array.from(
      { length: FFT_SIZE },
      (_, index) => 0.25 + 0.5 * Math.sin((2 * Math.PI * 440 * index) / sampleRate),
    );
    const spectrum = computeSpectrum(removePcmDcOffset(samples), sampleRate);
    expect(spectrum).not.toBeNull();
    const fundamentalBin = Math.round(440 / spectrum!.binHz);
    const peak = Math.max(
      spectrum!.magnitudes[fundamentalBin - 2]!,
      spectrum!.magnitudes[fundamentalBin - 1]!,
      spectrum!.magnitudes[fundamentalBin]!,
      spectrum!.magnitudes[fundamentalBin + 1]!,
      spectrum!.magnitudes[fundamentalBin + 2]!,
    );
    expect(spectrum!.magnitudes[1]).toBeLessThan(peak * 0.01);
  });

  it('keeps a steady note phase-locked across adjacent overlapping PCM windows', () => {
    const sampleRate = 17_600;
    const frequency = 440;
    const startA = 1.25;
    const startB = startA + 53 / sampleRate;
    const makeWindow = (start: number) => Float32Array.from(
      { length: 2_000 },
      (_, index) => Math.sin(2 * Math.PI * frequency * (start + index / sampleRate)),
    );
    const pointsFor = (start: number) => {
      const pcm = makeWindow(start);
      const timed = timedSamplesFromPcm(pcm, sampleRate, start);
      return phaseLockedWaveform(normalisePeak(removeDc(timed)), frequency);
    };
    const a = pointsFor(startA);
    const b = pointsFor(startB);
    expect(a).toHaveLength(b.length);
    // The first point must advance by the real phase elapsed between window starts.
    const angle = (point: { x: number; y: number }) => Math.atan2(point.y, point.x);
    const wrapped = (radians: number) => Math.atan2(Math.sin(radians), Math.cos(radians));
    const expectedOffset = 2 * Math.PI * frequency * (startB - startA);
    expect(wrapped(angle(b[0]!) - angle(a[0]!))).toBeCloseTo(wrapped(expectedOffset), 5);

    // Compare the closed geometric traces, not array indices. A stride coprime with
    // the 40 samples/period visits every phase rather than aliasing four positions.
    expect(traceDistance(a, b, 3)).toBeLessThan(1e-3);
  });

  it('bounds PCM geometry while preserving the original capture-time spacing', () => {
    expect(pcmSamplingStride(8_192)).toBe(1);
    expect(pcmSamplingStride(16_384)).toBe(2);
    expect(pcmSamplingStride(32_768)).toBe(4);
    expect(pcmSamplingStride(0)).toBe(1);
    expect(() => pcmSamplingStride(-1)).toThrow(RangeError);

    const rate = 44_100;
    const samples = timedSamplesFromPcm(new Float32Array(16_384), rate, 1.25);
    expect(samples).toHaveLength(8_192);
    expect(samples[0]!.t).toBe(1.25);
    expect(samples[1]!.t - samples[0]!.t).toBeCloseTo(2 / rate, 10);
  });

  it('rejects invalid PCM time bases', () => {
    expect(() => timedSamplesFromPcm(new Float32Array(32), 0, 0)).toThrow(RangeError);
    expect(() => timedSamplesFromPcm(new Float32Array(32), 16_000, -1)).toThrow(RangeError);
  });
});

describe('live spectrogram adapter', () => {
  it('puts low frequencies at the bottom and high frequencies at the top', () => {
    const min = 65;
    const max = 2_000;
    const height = 231;
    expect(spectrogramYForFrequency(min, min, max, height)).toBe(height - 1);
    expect(spectrogramYForFrequency(max, min, max, height)).toBe(0);
    expect(spectrogramYForFrequency(200, min, max, height))
      .toBeGreaterThan(spectrogramYForFrequency(400, min, max, height));
  });

  it('places guide lines at the selected profile ratios and repeats them by octave', () => {
    const notes = [
      { id: 'sa', label: 'Sa', frequencyHz: 220 },
      { id: 'ri', label: 'Ri', frequencyHz: 247.5 },
      { id: 'ga', label: 'Ga', frequencyHz: 275 },
    ];
    const guides = profileFrequencyGuides(notes, 100, 600);
    expect(guides.map((guide) => guide.frequencyHz))
      .toEqual([110, 123.75, 137.5, 220, 247.5, 275, 440, 495, 550]);

    const baseOctave = guides.filter((guide) => guide.octaveShift === 0);
    const y = (frequencyHz: number) => spectrogramYForFrequency(frequencyHz, 100, 600, 231);
    const firstGap = y(baseOctave[0]!.frequencyHz) - y(baseOctave[1]!.frequencyHz);
    const secondGap = y(baseOctave[1]!.frequencyHz) - y(baseOctave[2]!.frequencyHz);
    expect(Math.abs(firstGap - secondGap)).toBeGreaterThan(0.1);
  });

  it('maps the 432 Hz reference tone to its logarithmic spectrogram row', () => {
    const spectrum = computeSpectrum(tone(432), SAMPLE_RATE);
    expect(spectrum).not.toBeNull();
    const history = new SpectrogramHistory();
    history.push(spectrum!);
    const buffer = history.buffer;
    const column = (buffer.cursor - 1 + buffer.width) % buffer.width;
    const offset = column * buffer.height;
    let strongest = 0;
    for (let row = 1; row < buffer.height; row += 1) {
      if (buffer.data[offset + row]! > buffer.data[offset + strongest]!) strongest = row;
    }
    expect(Math.abs(rowForFrequency(buffer, 432) - strongest)).toBeLessThanOrEqual(1);
  });

  it('uses the shared buffer dimensions and a relative-to-peak level scale', () => {
    const history = new SpectrogramHistory(12, {
      rows: 96,
      minFrequencyHz: 80,
      maxFrequencyHz: 1_500,
      floorDb: -72,
    });
    history.push(computeSpectrum(tone(660), SAMPLE_RATE)!);
    expect(history.buffer.width).toBe(12);
    expect(history.buffer.height).toBe(96);
    expect(history.buffer.minDb).toBe(-72);
    expect(history.buffer.maxDb).toBe(0);
    expect(history.buffer.data.some((value) => value === 0)).toBe(true);
  });

  it('rejects invalid display ranges through the canonical core', () => {
    expect(() => new SpectrogramHistory(12, { minFrequencyHz: 0 })).toThrow(RangeError);
    expect(() => new SpectrogramHistory(12, { minFrequencyHz: 1_000, maxFrequencyHz: 900 })).toThrow(RangeError);
    expect(() => new SpectrogramHistory(0)).toThrow(RangeError);
  });

  it('bounds memory and preserves chronological order when the ring wraps', () => {
    const history = new SpectrogramHistory(2, { rows: 128 });
    const frames = [440, 660, 880].map((frequency) => computeSpectrum(tone(frequency), SAMPLE_RATE)!);
    for (const frame of frames) history.push(frame);

    expect(history.size).toBe(2);
    expect(history.buffer.overwritten).toBe(1);
    const width = history.buffer.width;
    const height = history.buffer.height;
    const firstColumn = (history.buffer.cursor - history.size + width) % width;
    const strongestFrequency = (columnIndex: number) => {
      const offset = columnIndex * height;
      let strongest = 0;
      for (let row = 1; row < height; row += 1) {
        if (history.buffer.data[offset + row]! > history.buffer.data[offset + strongest]!) strongest = row;
      }
      return history.buffer.minHz * Math.pow(
        history.buffer.maxHz / history.buffer.minHz,
        strongest / (height - 1),
      );
    };
    const firstHz = strongestFrequency(firstColumn);
    const secondHz = strongestFrequency((firstColumn + 1) % width);
    expect(Math.abs(firstHz - 660) / 660).toBeLessThan(0.06);
    expect(Math.abs(secondHz - 880) / 880).toBeLessThan(0.06);
  });

  it('clears the canonical waterfall without retaining stale frames', () => {
    const history = new SpectrogramHistory();
    history.push(computeSpectrum(tone(440), SAMPLE_RATE)!);
    history.clear();
    expect(history.size).toBe(0);
    expect(history.buffer.filled).toBe(0);
    expect(history.buffer.overwritten).toBe(0);
    expect(history.buffer.data.every((value) => value === history.buffer.minDb)).toBe(true);
  });
});

describe('live spectrum analyser adapter', () => {
  it('maps frequency logarithmically and dBFS linearly', () => {
    expect(spectrumAnalyzerXForFrequency(20, 20, 20_000, 100)).toBe(0);
    expect(spectrumAnalyzerXForFrequency(20_000, 20, 20_000, 100)).toBe(100);
    expect(spectrumAnalyzerXForFrequency(Math.sqrt(20 * 20_000), 20, 20_000, 100))
      .toBeCloseTo(50, 10);
    expect(spectrumAnalyzerYForDb(0, -100, 0, 100)).toBe(0);
    expect(spectrumAnalyzerYForDb(-100, -100, 0, 100)).toBe(100);
    expect(spectrumAnalyzerYForDb(-50, -100, 0, 100)).toBe(50);
    expect(spectrumMagnitudeToDb(0.5)).toBeCloseTo(-6.0206, 3);
    expect(spectrumMagnitudeToDb(0)).toBe(-100);
    expect(() => spectrumAnalyzerXForFrequency(0, 20, 20_000, 100)).toThrow(RangeError);
    expect(() => spectrumAnalyzerYForDb(-20, 0, 0, 100)).toThrow(RangeError);
  });

  it('draws a 20 Hz–20 kHz filled trace and marks the measured fundamental', () => {
    const labels: string[] = [];
    let lineToCalls = 0;
    let fillCalls = 0;
    const gradient = { addColorStop() {} } as unknown as CanvasGradient;
    const context = {
      setTransform() {},
      clearRect() {},
      fillRect() {},
      save() {},
      restore() {},
      beginPath() {},
      moveTo() {},
      lineTo() { lineToCalls += 1; },
      stroke() {},
      closePath() {},
      fill() { fillCalls += 1; },
      fillText(text: string) { labels.push(text); },
      setLineDash() {},
      createLinearGradient() { return gradient; },
    } as unknown as CanvasRenderingContext2D;
    const canvas = {
      width: 960,
      height: 320,
      dataset: {} as Record<string, string>,
      getBoundingClientRect: () => ({ width: 900, height: 300 }),
      getContext: () => context,
    } as unknown as HTMLCanvasElement;

    vi.stubGlobal('window', { devicePixelRatio: 1 });
    try {
      drawSpectrumAnalyzer(
        canvas,
        computeSpectrum(tone(432, 0.5), SAMPLE_RATE),
        [{ id: 'sa', label: 'Sa', frequencyHz: 216 }],
        'sa',
        432,
      );
    } finally {
      vi.unstubAllGlobals();
    }

    expect(canvas.dataset.frequencyAxisOrientation).toBe('low-left-high-right-log');
    expect(canvas.dataset.frequencyRangeHz).toBe('20-20000');
    expect(canvas.dataset.levelScale).toBe('dBFS');
    expect(canvas.dataset.levelRangeDb).toBe('-100-0');
    expect(Number(canvas.dataset.profileGuideCount)).toBeGreaterThan(0);
    expect(Number(canvas.dataset.frameCount)).toBe(1);
    expect(Number(canvas.dataset.peakFrequencyHz)).toBeCloseTo(432, -1);
    expect(Number(canvas.dataset.peakLevelDb)).toBeLessThan(0);
    expect(lineToCalls).toBeGreaterThan(500);
    expect(fillCalls).toBeGreaterThan(0);
    expect(labels).toContain('dBFS');
    expect(labels).toContain('-100');
    expect(labels).toContain('20k');
    expect(labels).toContain('432 Hz');
  });

  it('keeps the axis visible without a signal and does not invent a peak', () => {
    const labels: string[] = [];
    const context = {
      setTransform() {},
      clearRect() {},
      fillRect() {},
      save() {},
      restore() {},
      beginPath() {},
      moveTo() {},
      lineTo() {},
      stroke() {},
      fillText(text: string) { labels.push(text); },
      setLineDash() {},
    } as unknown as CanvasRenderingContext2D;
    const canvas = {
      width: 960,
      height: 320,
      dataset: { frameCount: '0' } as Record<string, string>,
      getBoundingClientRect: () => ({ width: 900, height: 300 }),
      getContext: () => context,
    } as unknown as HTMLCanvasElement;

    vi.stubGlobal('window', { devicePixelRatio: 1 });
    try {
      drawSpectrumAnalyzer(canvas, null);
    } finally {
      vi.unstubAllGlobals();
    }

    expect(canvas.dataset.frameCount).toBe('0');
    expect(canvas.dataset.peakFrequencyHz).toBeUndefined();
    expect(labels).toContain('dBFS');
    expect(labels).toContain('20k');
  });
});

describe('circular oscillogram canvas adapter', () => {
  it('uses the actual capture sample rate for the phase-portrait delay and bounds canvas work', () => {
    const sampleRate = 44_100;
    const frequency = 440;
    const pcm = Float32Array.from(
      { length: 16_384 },
      (_, index) => 0.5 * Math.sin((2 * Math.PI * frequency * index) / sampleRate),
    );

    const stride = pcmSamplingStride(pcm.length);
    expect(stride).toBe(2);
    const timed = timedSamplesFromPcm(pcm, sampleRate, 1.25);
    expect(timed).toHaveLength(8_192);
    expect(timed[1]!.t - timed[0]!.t).toBeCloseTo(stride / sampleRate, 10);

    const paths: Array<Array<{ x: number; y: number }>> = [];
    let activePath: Array<{ x: number; y: number }> = [];
    const context = {
      setTransform() {},
      clearRect() {},
      beginPath() {
        activePath = [];
        paths.push(activePath);
      },
      arc() {},
      moveTo(x: number, y: number) {
        activePath.push({ x, y });
      },
      lineTo(x: number, y: number) {
        activePath.push({ x, y });
      },
      stroke() {},
      closePath() {},
    } as unknown as CanvasRenderingContext2D;
    const canvas = {
      width: 960,
      height: 320,
      getBoundingClientRect: () => ({ width: 960, height: 320 }),
      getContext: () => context,
    } as unknown as HTMLCanvasElement;

    vi.stubGlobal('window', { devicePixelRatio: 1 });
    let rendered = false;
    try {
      rendered = drawCircularOscillogram(
        canvas,
        pcm,
        sampleRate,
        frequency,
        'portrait',
        1.25,
      );
    } finally {
      vi.unstubAllGlobals();
    }

    expect(rendered).toBe(true);
    const waveform = paths.at(-1) ?? [];
    expect(waveform.length).toBeGreaterThan(1_000);
    expect(waveform.length).toBeLessThanOrEqual(4_096);

    // This fixture activates bounded PCM decimation (stride 2). A pure sine
    // at the corresponding effective quarter-period delay must still trace a circle.
    const cx = 480;
    const cy = 160;
    const radius = Math.min(960, 320) * 0.38;
    const radii = waveform.map((point) => Math.hypot(point.x - cx, point.y - cy) / radius);
    expect(Math.max(...radii) - Math.min(...radii)).toBeLessThan(0.08);
  });
});

