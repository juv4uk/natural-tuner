import { describe, expect, it } from 'vitest';
import { computeSpectrum } from '../src/audio/spectrum';
import {
  SpectrogramHistory,
  removePcmDcOffset,
  spectrumToLogDbColumn,
  timedSamplesFromPcm,
} from '../src/ui/live-audio-visualizations';
import {
  normalisePeak,
  phaseLockedWaveform,
  removeDc,
  traceDistance,
} from '../src/prototypes/circular-waveform';

const SAMPLE_RATE = 48_000;
const FFT_SIZE = 8_192;

function tone(frequencyHz: number, amplitude = 0.5): Float32Array {
  const samples = new Float32Array(FFT_SIZE);
  for (let index = 0; index < samples.length; index += 1) {
    samples[index] = amplitude * Math.sin((2 * Math.PI * frequencyHz * index) / SAMPLE_RATE);
  }
  return samples;
}

function strongestRow(column: Float32Array): number {
  let bestIndex = 0;
  for (let index = 1; index < column.length; index += 1) {
    if (column[index]! > column[bestIndex]!) bestIndex = index;
  }
  return bestIndex;
}

function rowFrequency(row: number, rows: number, minHz = 65, maxHz = 2_000): number {
  return minHz * Math.pow(maxHz / minHz, row / (rows - 1));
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

  it('rejects invalid PCM time bases', () => {
    expect(() => timedSamplesFromPcm(new Float32Array(32), 0, 0)).toThrow(RangeError);
    expect(() => timedSamplesFromPcm(new Float32Array(32), 16_000, -1)).toThrow(RangeError);
  });
});

describe('live spectrogram mapping', () => {
  it('maps a 440 Hz sine to the logarithmic row nearest 440 Hz', () => {
    const spectrum = computeSpectrum(tone(440), SAMPLE_RATE);
    expect(spectrum).not.toBeNull();
    const column = spectrumToLogDbColumn(spectrum!);
    const row = strongestRow(column);
    expect(Math.abs(rowFrequency(row, column.length) - 440) / 440).toBeLessThan(0.04);
  });

  it('keeps the configured row count and finite dBFS values', () => {
    const spectrum = computeSpectrum(tone(660), SAMPLE_RATE);
    const column = spectrumToLogDbColumn(spectrum!, { rows: 96, minFrequencyHz: 80, maxFrequencyHz: 1_500 });
    expect(column).toHaveLength(96);
    expect([...column].every(Number.isFinite)).toBe(true);
  });

  it('rejects invalid display ranges instead of silently making a misleading axis', () => {
    const spectrum = computeSpectrum(tone(440), SAMPLE_RATE);
    expect(() => spectrumToLogDbColumn(spectrum!, { minFrequencyHz: 0 })).toThrow(RangeError);
    expect(() => spectrumToLogDbColumn(spectrum!, { minFrequencyHz: 1_000, maxFrequencyHz: 900 })).toThrow(RangeError);
  });

  it('bounds memory and preserves chronological order when the ring wraps', () => {
    const history = new SpectrogramHistory(2, { rows: 128 });
    const frames = [440, 660, 880].map((frequency) => computeSpectrum(tone(frequency), SAMPLE_RATE)!);
    for (const frame of frames) history.push(frame);

    expect(history.size).toBe(2);
    const columns = history.snapshot();
    expect(columns).toHaveLength(2);
    const firstHz = rowFrequency(strongestRow(columns[0]!), history.rows);
    const secondHz = rowFrequency(strongestRow(columns[1]!), history.rows);
    expect(Math.abs(firstHz - 660) / 660).toBeLessThan(0.05);
    expect(Math.abs(secondHz - 880) / 880).toBeLessThan(0.05);
  });

  it('clears the waterfall without retaining stale frames', () => {
    const history = new SpectrogramHistory();
    history.push(computeSpectrum(tone(440), SAMPLE_RATE)!);
    history.clear();
    expect(history.size).toBe(0);
    expect(history.snapshot()).toHaveLength(0);
  });
});
