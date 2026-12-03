import { describe, expect, it } from 'vitest';
import {
  periodSamples,
  phaseLockedWaveform,
  phasePortrait,
  polarWaveform,
  rms,
  shouldDraw,
} from '../src/proto/circular-waveform';
import { TEST_SCENARIOS, generateTestSignal } from '../src/proto/test-signals';

const SAMPLE_RATE = 48_000;
const F0 = 440;

function signal(scenario: Parameters<typeof generateTestSignal>[0], seconds = 0.5) {
  return generateTestSignal(scenario, { sampleRate: SAMPLE_RATE, seconds, frequencyHz: F0 });
}

describe('Polar waveform', () => {
  it('draws a stable sine as a smooth ring, not a jagged mess', () => {
    const points = polarWaveform(signal('stable-sine'));
    expect(points.length).toBe(256);
    // A sine sampled across the window sweeps the full radius range.
    const radii = points.map((point) => point.radius);
    expect(Math.max(...radii) - Math.min(...radii)).toBeGreaterThan(0.2);
  });

  it('uses the angle for time, which is why it is not the pitch dial', () => {
    // Same angle, different sample → the angle is a position in the window.
    const points = polarWaveform(signal('stable-sine'));
    expect(points[0]!.angle).toBe(0);
    expect(points[points.length - 1]!.angle).toBeLessThan(2 * Math.PI);
  });

  it('draws nothing at all for silence, instead of a perfect circle', () => {
    // An empty buffer drawn as a ring would read as "a very clean tone".
    expect(polarWaveform(signal('silence'))).toEqual([]);
  });

  it('keeps a short attack short: the quiet tail is not stretched into a tone', () => {
    const samples = signal('short-attack', 0.2);
    const points = polarWaveform(samples);
    expect(points.length).toBeGreaterThan(0);
    // Most of the window is silence, so the ring is mostly flat.
    const radii = points.map((point) => point.radius);
    const flat = radii.filter((radius) => Math.abs(radius - 0.75) < 0.01).length;
    expect(flat).toBeGreaterThan(points.length / 3);
  });
});

describe('Phase-locked waveform', () => {
  it('averages a stable sine into one clean cycle', () => {
    const result = phaseLockedWaveform(signal('stable-sine'), F0, SAMPLE_RATE);
    expect(result.points.length).toBe(256);
    expect(result.cycles).toBeGreaterThan(100);
    expect(result.consistency).toBeGreaterThan(0.9);
  });

  it('demands the reference match the signal, and shows exactly why', () => {
    // This is the requirement the whole mode rests on. Folding at the nominal
    // 440 Hz a note that is five cents high smears the shape: over half a second
    // the phase slips 0.64 of a cycle, so the average is a blur.
    const measured = F0 * 2 ** (5 / 1200);   // 441.27 Hz, what the tracker would report
    const samples = signal('stable-plus-5-cents');

    const atNominal = phaseLockedWaveform(samples, F0, SAMPLE_RATE);
    const atMeasured = phaseLockedWaveform(samples, measured, SAMPLE_RATE);

    expect(atNominal.consistency).toBeLessThan(0.3);
    expect(atMeasured.consistency).toBeGreaterThan(0.9);
    // Rule of thumb: the smear in cycles is |f − f_ref| × window length.
    expect(Math.abs(measured - F0) * 0.5).toBeCloseTo(0.64, 1);
  });

  it('loses consistency when the pitch moves, and that is the signal it gives', () => {
    // A glissando smears the fold: the shape differs from cycle to cycle.
    const glide = phaseLockedWaveform(signal('glissando'), F0, SAMPLE_RATE);
    const stable = phaseLockedWaveform(signal('stable-sine'), F0, SAMPLE_RATE);
    expect(glide.consistency).toBeLessThan(stable.consistency);
  });

  it('shows harmonics as shape, with the same period as the fundamental', () => {
    // The point of the whole mode: timbre changes the curve, not the pitch.
    const rich = phaseLockedWaveform(signal('harmonic-rich'), F0, SAMPLE_RATE);
    const sine = phaseLockedWaveform(signal('stable-sine'), F0, SAMPLE_RATE);
    expect(rich.points.length).toBe(sine.points.length);
    const difference = rich.points.reduce(
      (sum, point, index) => sum + Math.abs(point.radius - sine.points[index]!.radius),
      0,
    );
    expect(difference / rich.points.length).toBeGreaterThan(0.02);
  });

  it('refuses to fold when the window holds less than one period', () => {
    const tiny = generateTestSignal('stable-sine', { sampleRate: SAMPLE_RATE, seconds: 0.001 });
    const result = phaseLockedWaveform(tiny, F0, SAMPLE_RATE);
    expect(result.cycles).toBe(0);
    expect(result.points).toEqual([]);
  });

  it('derives the period from the supplied frequency, not from peaks', () => {
    expect(periodSamples(440, 48_000)).toBeCloseTo(109.09, 1);
    expect(() => periodSamples(0, 48_000)).toThrow(RangeError);
  });
});

describe('Phase portrait', () => {
  const delay = Math.round(periodSamples(F0, SAMPLE_RATE) / 4);

  it('turns a pure sine into a circle', () => {
    const points = phasePortrait(signal('stable-sine'), delay);
    const radii = points.map((point) => Math.hypot(point.x, point.y));
    const spread = Math.max(...radii) - Math.min(...radii);
    // A sine against its quadrature is a circle: radius nearly constant.
    expect(spread).toBeLessThan(0.1);
  });

  it('turns a harmonic-rich tone into a closed rosette, not a circle', () => {
    const points = phasePortrait(signal('harmonic-rich'), delay);
    const radii = points.map((point) => Math.hypot(point.x, point.y));
    const spread = Math.max(...radii) - Math.min(...radii);
    expect(spread).toBeGreaterThan(0.15);
  });

  it('draws nothing for silence', () => {
    expect(phasePortrait(signal('silence'), delay)).toEqual([]);
  });

  it('refuses a nonsense delay', () => {
    expect(() => phasePortrait(signal('stable-sine'), 0)).toThrow(RangeError);
  });
});

describe('The ten required scenarios', () => {
  it('covers every scenario in the brief', () => {
    expect(TEST_SCENARIOS).toHaveLength(10);
  });

  it('produces a drawable result for every scenario except silence', () => {
    for (const scenario of TEST_SCENARIOS) {
      const samples = signal(scenario, 0.3);
      const polar = polarWaveform(samples);
      if (scenario === 'silence') {
        expect(polar, scenario).toEqual([]);
      } else {
        expect(polar.length, scenario).toBe(256);
      }
    }
  });

  it('tells the two "quiet" cases apart: silence versus a short attack', () => {
    // Both have low RMS, but only one has a note in it.
    const silence = signal('silence', 0.2);
    const attack = signal('short-attack', 0.2);
    expect(rms(silence)).toBe(0);
    expect(rms(attack)).toBeGreaterThan(0);
    expect(shouldDraw(silence)).toBe(false);
    expect(shouldDraw(attack)).toBe(true);
  });

  it('does not mistake noise for a clean tone', () => {
    const noisy = phaseLockedWaveform(signal('noisy'), F0, SAMPLE_RATE);
    const clean = phaseLockedWaveform(signal('stable-sine'), F0, SAMPLE_RATE);
    expect(noisy.consistency).toBeLessThan(clean.consistency);
  });

  it('survives an octave jump without claiming one continuous wave', () => {
    // Half the window is 440 Hz, half is 880: folding at 440 smears exactly half.
    const jump = phaseLockedWaveform(signal('octave-jump'), F0, SAMPLE_RATE);
    const stable = phaseLockedWaveform(signal('stable-sine'), F0, SAMPLE_RATE);
    expect(jump.consistency).toBeLessThan(stable.consistency);
  });
});
