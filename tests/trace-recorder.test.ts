import { describe, expect, it } from 'vitest';
import { analyzeOrnamentTrace } from '../src/core/ornament';
import {
  PitchTraceRecorder,
  serializePitchTraceCsv,
  type PitchTraceRecorderOptions,
} from '../src/core/trace-recorder';

describe('PitchTraceRecorder', () => {
  it('records accepted readings on a relative time axis', () => {
    const recorder = new PitchTraceRecorder({ minSampleIntervalMs: 10 });
    recorder.start();
    expect(recorder.durationMs).toBe(0);

    expect(recorder.add(1_000, 440)).toBe(true);
    expect(recorder.add(1_010, 442)).toBe(true);
    expect(recorder.getPoints()).toEqual([
      { timeMs: 0, frequencyHz: 440 },
      { timeMs: 10, frequencyHz: 442 },
    ]);
    expect(recorder.durationMs).toBe(10);
  });

  it('exposes the lead-in and can export timestamps aligned to the audio start', () => {
    const recorder = new PitchTraceRecorder({ minSampleIntervalMs: 10 });
    recorder.start();
    expect(recorder.firstSampleOffsetMs).toBeNull();
    recorder.add(240, 440);
    recorder.add(250, 442);

    expect(recorder.firstSampleOffsetMs).toBe(240);
    expect(serializePitchTraceCsv(recorder.getPoints(), recorder.firstSampleOffsetMs ?? 0))
      .toBe('time_ms,frequency_hz\n240.00,440.000\n250.00,442.000');
    recorder.reset();
    expect(recorder.firstSampleOffsetMs).toBeNull();
  });

  it('throttles readings without inventing or repeating samples', () => {
    const recorder = new PitchTraceRecorder({ minSampleIntervalMs: 20 });
    recorder.start();

    expect(recorder.add(0, 440)).toBe(true);
    expect(recorder.add(10, 441)).toBe(false);
    expect(recorder.add(20, 442)).toBe(true);
    expect(recorder.getPoints()).toEqual([
      { timeMs: 0, frequencyHz: 440 },
      { timeMs: 20, frequencyHz: 442 },
    ]);
  });

  it('keeps gaps when the pitch tracker has no valid reading', () => {
    const recorder = new PitchTraceRecorder({ minSampleIntervalMs: 10 });
    recorder.start();

    expect(recorder.add(0, 440)).toBe(true);
    expect(recorder.add(20, 0)).toBe(false);
    expect(recorder.add(40, 441)).toBe(true);
    expect(recorder.getPoints()).toEqual([
      { timeMs: 0, frequencyHz: 440 },
      { timeMs: 40, frequencyHz: 441 },
    ]);
  });

  it('ignores invalid and out-of-range frequency estimates', () => {
    const recorder = new PitchTraceRecorder({
      minSampleIntervalMs: 10,
      minFrequencyHz: 100,
      maxFrequencyHz: 1_000,
    });
    recorder.start();

    expect(recorder.add(0, Number.NaN)).toBe(false);
    expect(recorder.add(10, 99.9)).toBe(false);
    expect(recorder.add(20, 1_000.1)).toBe(false);
    expect(recorder.add(30, 440)).toBe(true);
    expect(recorder.getPoints()).toEqual([{ timeMs: 0, frequencyHz: 440 }]);
  });

  it('requires strictly increasing finite timestamps', () => {
    const recorder = new PitchTraceRecorder({ minSampleIntervalMs: 10 });
    recorder.start();
    expect(recorder.add(10, 440)).toBe(true);
    expect(() => recorder.add(10, 441)).toThrow(RangeError);
    expect(() => recorder.add(9, 441)).toThrow(RangeError);
    expect(recorder.add(Number.NaN, 441)).toBe(false);
  });

  it('stops recording and returns a defensive copy', () => {
    const recorder = new PitchTraceRecorder({ minSampleIntervalMs: 10 });
    recorder.start();
    recorder.add(0, 440);
    recorder.add(10, 441);

    const stopped = recorder.stop();
    stopped[0]!.frequencyHz = 999;
    expect(recorder.state).toBe('stopped');
    expect(recorder.add(20, 442)).toBe(false);
    expect(recorder.getPoints()[0]!.frequencyHz).toBe(440);
  });

  it('automatically completes at the maximum duration', () => {
    const recorder = new PitchTraceRecorder({
      minSampleIntervalMs: 10,
      maxDurationMs: 30,
    });
    recorder.start();

    expect(recorder.add(100, 440)).toBe(true);
    expect(recorder.add(110, 441)).toBe(true);
    expect(recorder.add(120, 442)).toBe(true);
    expect(recorder.add(130, 443)).toBe(true);
    expect(recorder.state).toBe('complete');
    expect(recorder.durationMs).toBe(30);
    expect(recorder.add(140, 444)).toBe(false);
  });

  it('automatically completes at the maximum sample count', () => {
    const recorder = new PitchTraceRecorder({
      minSampleIntervalMs: 10,
      maxDurationMs: 1_000,
      maxSamples: 4,
    });
    recorder.start();

    for (let index = 0; index < 4; index += 1) {
      expect(recorder.add(index * 10, 440 + index)).toBe(true);
    }
    expect(recorder.sampleCount).toBe(4);
    expect(recorder.state).toBe('complete');
    expect(recorder.add(50, 445)).toBe(false);
  });

  it('can be reset and reused for a fresh trace', () => {
    const recorder = new PitchTraceRecorder({ minSampleIntervalMs: 10 });
    recorder.start();
    recorder.add(100, 440);
    recorder.reset();

    expect(recorder.state).toBe('idle');
    expect(recorder.sampleCount).toBe(0);
    expect(recorder.add(120, 441)).toBe(false);

    recorder.start();
    expect(recorder.add(500, 442)).toBe(true);
    expect(recorder.getPoints()).toEqual([{ timeMs: 0, frequencyHz: 442 }]);
  });

  it('serializes a trace with stable decimal formatting', () => {
    expect(serializePitchTraceCsv([
      { timeMs: 0, frequencyHz: 440 },
      { timeMs: 20.125, frequencyHz: 442.12345 },
    ])).toBe('time_ms,frequency_hz\n0.00,440.000\n20.13,442.123');
    expect(serializePitchTraceCsv([])).toBe('time_ms,frequency_hz');
    expect(() => serializePitchTraceCsv([], -1)).toThrow(RangeError);
  });

  it('validates CSV input points', () => {
    expect(() => serializePitchTraceCsv([
      { timeMs: 0, frequencyHz: 440 },
      { timeMs: 0, frequencyHz: 441 },
    ])).toThrow(RangeError);
    expect(() => serializePitchTraceCsv([
      { timeMs: 0, frequencyHz: Number.NaN },
    ])).toThrow(TypeError);
  });

  it('feeds a captured glide directly into the ornament analyzer', () => {
    const recorder = new PitchTraceRecorder({ minSampleIntervalMs: 20 });
    recorder.start();

    [0, 10, 20, 30, 40].forEach((cents, index) => {
      expect(recorder.add(index * 20, 440 * 2 ** (cents / 1_200))).toBe(true);
    });

    const result = analyzeOrnamentTrace(recorder.stop());
    expect(result.intervalCents).toBeCloseTo(40, 5);
    expect(result.direction).toBe('ascending');
    expect(result.sampleCount).toBe(5);
  });

  it('rejects unsafe recording options', () => {
    const invalid: PitchTraceRecorderOptions[] = [
      { minSampleIntervalMs: 0 },
      { maxDurationMs: 1, minSampleIntervalMs: 10 },
      { maxSamples: 3 },
      { minFrequencyHz: 0 },
      { minFrequencyHz: 1_000, maxFrequencyHz: 100 },
    ];

    for (const options of invalid) {
      expect(() => new PitchTraceRecorder(options)).toThrow(RangeError);
    }
  });
});
