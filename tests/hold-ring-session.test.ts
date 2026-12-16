import { describe, expect, it } from 'vitest';
import { HoldRingSession } from '../src/core/hold-ring-session';

const TARGET = 440;

function frequencyAtCents(cents: number): number {
  return TARGET * 2 ** (cents / 1_200);
}

function feed(
  session: HoldRingSession,
  stepMs: number,
  durationMs: number,
  cents = 0,
  confidence = 0.9,
): void {
  for (let atMs = 0; atMs <= durationMs; atMs += stepMs) {
    session.addMeasurement({
      frequencyHz: frequencyAtCents(cents),
      targetFrequencyHz: TARGET,
      confidence,
      atMs,
    });
  }
}

describe('HoldRingSession', () => {
  it('converts tracker frequency to cents from the selected target', () => {
    const session = new HoldRingSession();
    session.addMeasurement({
      frequencyHz: frequencyAtCents(5),
      targetFrequencyHz: TARGET,
      confidence: 0.9,
      atMs: 0,
    });
    session.addMeasurement({
      frequencyHz: frequencyAtCents(5),
      targetFrequencyHz: TARGET,
      confidence: 0.9,
      atMs: 120,
    });
    expect(session.snapshot(120).meanCents).toBeCloseTo(5, 6);
    expect(session.snapshot(120).verdict).toBe('warming');
  });

  it('preserves the observed-time fraction at 20 Hz and 50 Hz', () => {
    const at20Hz = new HoldRingSession();
    const at50Hz = new HoldRingSession();
    feed(at20Hz, 50, 1_500);
    feed(at50Hz, 20, 1_500);
    expect(at20Hz.snapshot(1_500).inTuneFraction).toBeCloseTo(1, 8);
    expect(at50Hz.snapshot(1_500).inTuneFraction).toBeCloseTo(1, 8);
    expect(at20Hz.snapshot(1_500).arcDeg).toBeCloseTo(at50Hz.snapshot(1_500).arcDeg, 8);
  });

  it('preserves an octave change from the tracker instead of folding it away', () => {
    const session = new HoldRingSession();
    session.addMeasurement({ frequencyHz: 440, targetFrequencyHz: 440, confidence: 0.9, atMs: 0 });
    session.addMeasurement({ frequencyHz: 880, targetFrequencyHz: 440, confidence: 0.9, atMs: 20 });
    expect(session.snapshot(40).meanCents).toBeCloseTo(600, 5);
  });

  it('does not turn one timestamp into a full ring', () => {
    const session = new HoldRingSession();
    session.addMeasurement({
      frequencyHz: TARGET,
      targetFrequencyHz: TARGET,
      confidence: 0.9,
      atMs: 100,
    });
    const state = session.snapshot(100);
    expect(state.inTuneFraction).toBe(0);
    expect(state.arcDeg).toBe(0);
    expect(state.verdict).toBe('warming');
  });

  it('rejects low-confidence frames without refreshing the last good observation', () => {
    const session = new HoldRingSession();
    feed(session, 20, 200);
    const accepted = session.addMeasurement({
      frequencyHz: TARGET,
      targetFrequencyHz: TARGET,
      confidence: 0.4,
      atMs: 450,
    });
    expect(accepted).toBe(false);
    expect(session.snapshot(451).verdict).toBe('silent');
  });

  it('becomes silent after a stale tracker frame', () => {
    const session = new HoldRingSession();
    feed(session, 20, 3_000);
    expect(session.snapshot(3_100).verdict).toBe('holding');
    expect(session.snapshot(3_251).verdict).toBe('silent');
    expect(session.snapshot(3_251).streakMs).toBe(0);
  });

  it('rejects invalid frequencies, confidence, and non-monotonic timestamps', () => {
    const session = new HoldRingSession();
    expect(session.addMeasurement({
      frequencyHz: 0,
      targetFrequencyHz: TARGET,
      confidence: 0.9,
      atMs: 0,
    })).toBe(false);
    expect(session.addMeasurement({
      frequencyHz: TARGET,
      targetFrequencyHz: TARGET,
      confidence: 1.2,
      atMs: 0,
    })).toBe(false);
    expect(session.addMeasurement({
      frequencyHz: TARGET,
      targetFrequencyHz: TARGET,
      confidence: 0.9,
      atMs: 100,
    })).toBe(true);
    expect(session.addMeasurement({
      frequencyHz: TARGET,
      targetFrequencyHz: TARGET,
      confidence: 0.9,
      atMs: 100,
    })).toBe(false);
    expect(session.addMeasurement({
      frequencyHz: TARGET,
      targetFrequencyHz: TARGET,
      confidence: 0.9,
      atMs: 99,
    })).toBe(false);
  });

  it('keeps the rolling window plus one boundary sample', () => {
    const session = new HoldRingSession();
    feed(session, 20, 6_000);
    expect(session.snapshot(6_000).sampleCount).toBeLessThanOrEqual(152);
    expect(session.snapshot(6_000).sampleCount).toBeGreaterThan(140);
  });

  it('clears history when the target or microphone session changes', () => {
    const session = new HoldRingSession();
    feed(session, 20, 600);
    session.reset();
    expect(session.snapshot(601).verdict).toBe('silent');
    expect(session.snapshot(601).sampleCount).toBe(0);
  });

  it('validates session options and snapshot arguments', () => {
    expect(() => new HoldRingSession({ windowMs: 0 })).toThrow(RangeError);
    expect(() => new HoldRingSession({ minimumConfidence: 1.1 })).toThrow(RangeError);
    const session = new HoldRingSession();
    expect(() => session.snapshot(Number.NaN)).toThrow(RangeError);
    expect(() => session.snapshot(0, 0)).toThrow(RangeError);
  });
});
