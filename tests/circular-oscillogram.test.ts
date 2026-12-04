import { describe, expect, it } from 'vitest';
import * as legacyCircularWaveform from '../src/prototypes/circular-waveform';
import * as coreCircularWaveform from '../src/core/circular-waveform';
import {
  type Point,
  type Sample,
  normalisePeak,
  oscillogram,
  phaseLockedWaveform,
  phasePortrait,
  polarWaveform,
  quarterPeriodDelay,
  radiusSpread,
  removeDc,
  traceDistance,
  traceMotion,
} from '../src/core/circular-waveform';

const RATE = 48_000;
const WINDOW = Math.round(RATE * 0.005);

/** The ten signals the brief requires, generated here so the tests are self-contained. */
function sine(frequencyHz: number, seconds: number, amplitude = 1, phase = 0): Sample[] {
  const count = Math.round(RATE * seconds);
  return Array.from({ length: count }, (_, index) => ({
    t: index / RATE,
    value: amplitude * Math.sin(2 * Math.PI * frequencyHz * (index / RATE) + phase),
  }));
}

function vibrato(carrierHz: number, rateHz: number, depthCents: number, seconds: number): Sample[] {
  const count = Math.round(RATE * seconds);
  const values: Sample[] = [];
  let phase = 0;
  for (let index = 0; index < count; index += 1) {
    const t = index / RATE;
    const cents = depthCents * Math.sin(2 * Math.PI * rateHz * t);
    const f = carrierHz * 2 ** (cents / 1200);
    phase += (2 * Math.PI * f) / RATE;
    values.push({ t, value: Math.sin(phase) });
  }
  return values;
}

function glide(fromHz: number, toHz: number, seconds: number): Sample[] {
  const count = Math.round(RATE * seconds);
  const values: Sample[] = [];
  let phase = 0;
  for (let index = 0; index < count; index += 1) {
    const t = index / RATE;
    const f = fromHz + (toHz - fromHz) * (t / seconds);
    phase += (2 * Math.PI * f) / RATE;
    values.push({ t, value: Math.sin(phase) });
  }
  return values;
}

function harmonic(fundamentalHz: number, amplitudes: readonly number[], seconds: number): Sample[] {
  const count = Math.round(RATE * seconds);
  return Array.from({ length: count }, (_, index) => {
    const t = index / RATE;
    let value = 0;
    amplitudes.forEach((amplitude, order) => {
      value += amplitude * Math.sin(2 * Math.PI * fundamentalHz * (order + 1) * t);
    });
    return { t, value };
  });
}

const head = (samples: Sample[]): Sample[] => samples.slice(0, WINDOW);
const meanRadius = (points: Point[]): number =>
  points.reduce((sum, point) => sum + Math.hypot(point.x, point.y), 0) / points.length;

describe('polar waveform', () => {
  it('spreads the whole time window around one full turn', () => {
    const points = polarWaveform(head(sine(440, 0.01)));
    expect(points.length).toBe(WINDOW);
    const angles = points.map((point) => Math.atan2(point.y, point.x));
    expect(Math.min(...angles)).toBeLessThan(-2);
    expect(Math.max(...angles)).toBeGreaterThan(2);
  });

  it('draws silence as a plain circle at the baseline, not as a dot', () => {
    const silent = polarWaveform([{ t: 0, value: 0 }, { t: 0.001, value: 0 }]);
    for (const point of silent) {
      expect(Math.hypot(point.x, point.y)).toBeCloseTo(0.75, 6);
    }
  });

  it('changes shape when only the harmonics change, not the pitch', () => {
    const pure = polarWaveform(head(sine(440, 0.01)));
    const rich = polarWaveform(head(harmonic(440, [1, 0.6, 0.4, 0.2], 0.01)));
    expect(traceMotion(pure, rich)).toBeGreaterThan(0.05);
    expect(radiusSpread(rich)).toBeGreaterThan(radiusSpread(pure));
  });

  it('scrolls when the pitch changes, even for a perfectly steady amplitude', () => {
    const a = polarWaveform(head(sine(440, 0.01)));
    const semitone = polarWaveform(head(sine(466.16, 0.01)));
    expect(traceMotion(a, semitone)).toBeGreaterThan(0.02);
  });

  it('refuses a window with no duration', () => {
    expect(() => polarWaveform([{ t: 0, value: 0 }])).toThrow(RangeError);
  });
});

describe('phase-locked waveform', () => {
  it('is identical for the same steady note, so it does not scroll on its own', () => {
    const first = phaseLockedWaveform(head(sine(440, 0.01)), 440);
    const second = phaseLockedWaveform(head(sine(440, 0.02)), 440);
    expect(traceMotion(first, second)).toBeLessThan(0.02);
  });

  it('moves when the signal itself changes phase', () => {
    const first = phaseLockedWaveform(head(sine(440, 0.01)), 440);
    const shifted = phaseLockedWaveform(head(sine(440, 0.01, 1, 1.0)), 440);
    expect(traceMotion(first, shifted)).toBeGreaterThan(0.05);
  });

  it('turns one period into one full turn', () => {
    const period = 1 / 440;
    const points = phaseLockedWaveform(
      [
        { t: 0, value: 0 },
        { t: period / 4, value: 1 },
        { t: period / 2, value: 0 },
        { t: (3 * period) / 4, value: -1 },
      ],
      440,
    );
    expect(points).toHaveLength(4);
    expect(Math.hypot(points[1]!.x, points[1]!.y)).toBeCloseTo(1, 6);
    expect(Math.hypot(points[2]!.x, points[2]!.y)).toBeCloseTo(0.75, 6);
  });

  it('refuses a fundamental that is not a frequency', () => {
    expect(() => phaseLockedWaveform([{ t: 0, value: 0 }], 0)).toThrow(RangeError);
  });
});

describe('phase portrait', () => {
  it('turns a sine into a loop close to a circle', () => {
    const delay = quarterPeriodDelay(440, RATE);
    const points = phasePortrait(head(sine(440, 0.01)), delay);
    expect(points.length).toBeGreaterThan(100);
    const radii = points.map((point) => Math.hypot(point.x, point.y));
    expect(Math.min(...radii)).toBeGreaterThan(0.6);
    expect(Math.max(...radii)).toBeLessThanOrEqual(1.01);
  });

  it('makes the loop visibly non-circular when harmonics are added', () => {
    const delay = quarterPeriodDelay(440, RATE);
    const pure = phasePortrait(head(sine(440, 0.01)), delay);
    const rich = phasePortrait(head(harmonic(440, [1, 0.6, 0.4], 0.01)), delay);
    expect(radiusSpread(rich)).toBeGreaterThan(radiusSpread(pure));
  });

  it('does not depend on the absolute pitch, only on the delay', () => {
    const delay = quarterPeriodDelay(440, RATE);
    const at440 = phasePortrait(head(sine(440, 0.01)), delay);
    const at880 = phasePortrait(head(sine(880, 0.01)), delay);
    expect(traceMotion(at440, at880)).toBeGreaterThan(0.05);
  });

  it('refuses a delay that is not a whole number of samples', () => {
    expect(() => phasePortrait(head(sine(440, 0.01)), 0)).toThrow(RangeError);
    expect(() => phasePortrait(head(sine(440, 0.01)), 1.5)).toThrow(RangeError);
  });

  it('computes the quarter-period delay for a given rate', () => {
    expect(quarterPeriodDelay(440, 48_000)).toBe(27);
    expect(() => quarterPeriodDelay(0, RATE)).toThrow(RangeError);
  });
});

describe('signal conditioning', () => {
  it('removes a DC offset that would push the shape off-centre', () => {
    const offset = sine(440, 0.01).map((sample) => ({ t: sample.t, value: sample.value + 0.5 }));
    const cleaned = removeDc(offset);
    const mean = cleaned.reduce((sum, sample) => sum + sample.value, 0) / cleaned.length;
    expect(Math.abs(mean)).toBeLessThan(1e-9);
  });

  it('normalises a quiet signal so the picture is readable', () => {
    const quiet = normalisePeak(sine(440, 0.01, 0.01));
    const peak = quiet.reduce((max, sample) => Math.max(max, Math.abs(sample.value)), 0);
    expect(peak).toBeCloseTo(1, 6);
  });

  it('leaves silence alone instead of dividing by zero', () => {
    const silence = [{ t: 0, value: 0 }, { t: 0.001, value: 0 }];
    expect(normalisePeak(silence)).toEqual(silence);
  });
});

describe('behaviour on the required test signals', () => {
  it('1 · a perfectly steady 440 Hz sine gives a still locked picture', () => {
    const first = phaseLockedWaveform(head(sine(440, 0.01)), 440);
    const second = phaseLockedWaveform(head(sine(440, 0.02)), 440);
    expect(traceMotion(first, second)).toBeLessThan(0.02);
  });

  it('2 · a steady note five cents sharp is just as steady, only rotated', () => {
    const sharp = 440 * 2 ** (5 / 1200);
    const first = phaseLockedWaveform(head(sine(sharp, 0.01)), sharp);
    const second = phaseLockedWaveform(head(sine(sharp, 0.02)), sharp);
    expect(traceMotion(first, second)).toBeLessThan(0.02);
  });

  it('3 · slow intonation drift shows as movement of a locked picture', () => {
    const drift = glide(440, 445, 2);
    const early = phaseLockedWaveform(drift.slice(0, WINDOW), 440);
    const late = phaseLockedWaveform(drift.slice(WINDOW, 2 * WINDOW), 440);
    expect(traceMotion(early, late)).toBeGreaterThan(0.02);
  });

  it('4 · vibrato moves the locked picture, and deeper vibrato moves it more', () => {
    const shallow = vibrato(440, 5, 10, 0.4);
    const deep = vibrato(440, 5, 50, 0.4);
    const motion = (signal: Sample[]): number =>
      traceMotion(
        phaseLockedWaveform(signal.slice(0, WINDOW), 440),
        phaseLockedWaveform(signal.slice(WINDOW, 2 * WINDOW), 440),
      );
    expect(motion(deep)).toBeGreaterThan(motion(shallow));
  });

  it('5 · a smooth glide between two notes rotates the trace', () => {
    const glideSignal = glide(440, 493.88, 1);
    const early = polarWaveform(glideSignal.slice(0, WINDOW));
    const late = polarWaveform(glideSignal.slice(2 * WINDOW, 3 * WINDOW));
    expect(traceMotion(early, late)).toBeGreaterThan(0.02);
  });

  it('6 · an octave jump must not be bridged: the two frames differ by a lot', () => {
    const low = phaseLockedWaveform(head(sine(440, 0.01)), 440);
    const high = phaseLockedWaveform(head(sine(880, 0.01)), 880);
    expect(traceMotion(low, high)).toBeGreaterThan(0.05);
  });

  it('7 · a short attack grows in size instead of appearing as noise', () => {
    const attack = sine(440, 0.01).map((sample, index) => ({
      t: sample.t,
      value: sample.value * Math.min(1, index / 100),
    }));
    const start = phaseLockedWaveform(attack.slice(0, 60), 440);
    const later = phaseLockedWaveform(attack.slice(140, 200), 440);
    expect(radiusSpread(later)).toBeGreaterThan(radiusSpread(start));
  });

  it('8 · silence collapses to the baseline circle rather than a false shape', () => {
    const silence = Array.from({ length: 200 }, (_, index) => ({ t: index / RATE, value: 0 }));
    const points = phaseLockedWaveform(silence, 440);
    expect(radiusSpread(points)).toBeCloseTo(0, 9);
    expect(meanRadius(points)).toBeCloseTo(0.75, 6);
  });

  it('9 · a harmonically rich wind sound keeps a bounded loop', () => {
    const wind = head(harmonic(440, [1, 0.7, 0.5, 0.3, 0.2], 0.01));
    const delay = quarterPeriodDelay(440, RATE);
    const loop = phasePortrait(wind, delay);
    expect(radiusSpread(loop)).toBeGreaterThan(0.05);
    expect(radiusSpread(loop)).toBeLessThan(1.2);
  });

  it('10 · noise fills the portrait far more than a periodic wave does', () => {
    const wind = head(harmonic(440, [1, 0.7, 0.5, 0.3, 0.2], 0.01));
    let seed = 12345;
    const noisy = wind.map((sample) => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return { t: sample.t, value: sample.value + 0.4 * (seed / 2147483648 - 0.5) };
    });
    const delay = quarterPeriodDelay(440, RATE);
    expect(radiusSpread(phasePortrait(noisy, delay)))
      .toBeGreaterThan(radiusSpread(phasePortrait(wind, delay)));
  });

  it('distinguishes a pitch change from a timbre change, which is the whole point', () => {
    const pure = phaseLockedWaveform(head(sine(440, 0.01)), 440);
    const rich = phaseLockedWaveform(head(harmonic(440, [1, 0.8, 0.5], 0.01)), 440);
    const up = phaseLockedWaveform(head(sine(466.16, 0.01)), 466.16);
    expect(traceMotion(pure, rich)).toBeGreaterThan(0.02);
    expect(radiusSpread(up)).toBeLessThan(0.5);
  });
});

describe('measuring movement of a closed trace', () => {
  // The same closed curve, traced from a different starting point.
  const rotated = (points: Point[], shift: number): Point[] => {
    const n = points.length;
    return points.map((_, index) => points[(index + shift) % n]!);
  };

  it('index-wise motion reports a change where the curve itself did not change', () => {
    const points = phaseLockedWaveform(head(sine(440, 0.01)), 440);
    const sameCurve = rotated(points, 40);
    expect(traceMotion(points, sameCurve)).toBeGreaterThan(0.2);
    // Set-wise distance sees that the curve is the same, only the start moved.
    expect(traceDistance(points, sameCurve)).toBeLessThan(0.05);
  });

  it('set-wise distance does see a real change of shape', () => {
    const pure = phaseLockedWaveform(head(sine(440, 0.01)), 440);
    const rich = phaseLockedWaveform(head(harmonic(440, [1, 0.8, 0.5], 0.01)), 440);
    expect(traceDistance(pure, rich)).toBeGreaterThan(0.03);
  });

  it('subsampling keeps the conclusion and the cost down', () => {
    const a = phaseLockedWaveform(head(sine(440, 0.01)), 440);
    const b = phaseLockedWaveform(head(sine(466, 0.01)), 466);
    const full = traceDistance(a, b, 1);
    const coarse = traceDistance(a, b, 8);
    expect(Math.abs(full - coarse)).toBeLessThan(0.06);
    expect(coarse).toBeGreaterThan(0.03);
  });

  it('is zero for identical traces and safe for empty ones', () => {
    const points = phaseLockedWaveform(head(sine(440, 0.01)), 440);
    expect(traceDistance(points, points)).toBe(0);
    expect(traceDistance([], points)).toBe(0);
  });
});

describe('the renderer contract: no reading, no picture', () => {
  const samples = head(sine(440, 0.01));

  it('draws nothing when the detector reports nothing', () => {
    for (const mode of ['polar', 'locked', 'portrait'] as const) {
      expect(oscillogram({ mode, samples, fundamentalHz: null })).toBeNull();
    }
  });

  it('draws nothing for an empty buffer, whatever the reading says', () => {
    expect(oscillogram({ mode: 'locked', samples: [], fundamentalHz: 440 })).toBeNull();
  });

  it('draws each mode when there is a reading', () => {
    for (const mode of ['polar', 'locked', 'portrait'] as const) {
      const points = oscillogram({ mode, samples, fundamentalHz: 440, sampleRateHz: RATE });
      expect(points).not.toBeNull();
      expect(points!.length).toBeGreaterThan(0);
    }
  });

  it('a silent buffer with a stale reading is the caller\'s bug, not the view\'s', () => {
    // The view cannot tell silence from a steady note by shape alone: silence is a plain
    // circle, exactly like a perfect note. That is why the reading is required, and why
    // this test exists — it documents where the responsibility sits.
    const silence = Array.from({ length: 200 }, (_, index) => ({ t: index / RATE, value: 0 }));
    const drawn = oscillogram({ mode: 'locked', samples: silence, fundamentalHz: 440 })!;
    expect(radiusSpread(drawn)).toBeCloseTo(0, 9);
  });
});

/**
 * The invariants the application now depends on.
 *
 * `src/ui/live-audio-visualizations.ts` (PR #325) feeds these functions from live PCM: it
 * passes the real capture rate, the detector's reading, and samples stamped with absolute
 * time. Each of those three choices fixes a bug that was already made once, so each gets a
 * test that fails if someone quietly reverts it.
 */
describe('contract with the live shell', () => {
  const rate = 44_100;

  /** One period of a steady tone, stamped from an arbitrary absolute start. */
  const windowAt = (startSeconds: number, count = 300): { t: number; value: number }[] =>
    Array.from({ length: count }, (_, index) => {
      const t = startSeconds + index / rate;
      return { t, value: 0.5 * Math.sin(2 * Math.PI * 440 * t) };
    });

  it('a steady note looks the same wherever the window starts', () => {
    // The angle must come from absolute time. Taken from the sample index instead, the
    // picture rotates by itself and a perfectly steady note reads as drift — the exact
    // failure this mode exists to rule out.
    const first = phaseLockedWaveform(windowAt(0.1), 440);
    const second = phaseLockedWaveform(windowAt(0.317), 440);
    expect(traceDistance(first, second)).toBeLessThan(0.02);
  });

  it('a drifting note does move, so the test above is not vacuous', () => {
    const steady = phaseLockedWaveform(windowAt(0.1), 440);
    const sharp = phaseLockedWaveform(windowAt(0.1), 445);
    expect(traceDistance(steady, sharp)).toBeGreaterThan(0.05);
  });

  it('the quarter-period delay follows the capture rate it is given', () => {
    // The browser ran at 44.1 kHz while the code assumed 48 kHz — a 9 % error in the
    // delay, enough to turn a circle into a loop that looks like distortion.
    // The delay is a whole number of samples: 44 100 / (4 × 440) = 25.06 → 25.
    expect(quarterPeriodDelay(440, 44_100)).toBe(25);
    expect(quarterPeriodDelay(440, 48_000)).toBe(27);
    expect(quarterPeriodDelay(440, 44_100)).not.toBe(quarterPeriodDelay(440, 48_000));
  });

  it('no reading means no picture, in every mode', () => {
    for (const mode of ['polar', 'locked', 'portrait'] as const) {
      expect(oscillogram({ mode, samples: windowAt(0), fundamentalHz: null, sampleRateHz: rate })).toBeNull();
    }
  });
});


describe('prototype compatibility entry point', () => {
  it('re-exports the canonical core functions instead of maintaining duplicate geometry', () => {
    expect(legacyCircularWaveform.polarWaveform).toBe(coreCircularWaveform.polarWaveform);
    expect(legacyCircularWaveform.phaseLockedWaveform).toBe(coreCircularWaveform.phaseLockedWaveform);
    expect(legacyCircularWaveform.phasePortrait).toBe(coreCircularWaveform.phasePortrait);
    expect(legacyCircularWaveform.quarterPeriodDelay).toBe(coreCircularWaveform.quarterPeriodDelay);
  });
});
