import { describe, expect, it } from 'vitest';
import { detectPitchMpm } from '../src/audio/mpm';
import { detectPitchYin } from '../src/audio/yin';
import {
  type Sample,
  phaseLockedWaveform,
  phasePortrait,
  quarterPeriodDelay,
  radiusSpread,
} from '../src/prototypes/circular-waveform';

/**
 * The oscillogram needs a fundamental. It must come from the app's own detector, not from
 * anything the view invents, so these tests wire the two together and check that the
 * picture behaves on what the detector actually returns.
 */

const RATE = 44_100;

function frame(frequencyHz: number, seconds = 2048 / RATE, amplitude = 0.3, harmonics: readonly number[] = [1]): Float32Array {
  const count = Math.round(RATE * seconds);
  const out = new Float32Array(count);
  for (let index = 0; index < count; index += 1) {
    const t = index / RATE;
    let value = 0;
    harmonics.forEach((weight, order) => {
      value += weight * Math.sin(2 * Math.PI * frequencyHz * (order + 1) * t);
    });
    out[index] = (amplitude * value) / harmonics.reduce((a, b) => a + b, 0);
  }
  return out;
}

const toSamples = (buffer: Float32Array): Sample[] =>
  Array.from(buffer, (value, index) => ({ t: index / RATE, value }));

describe('oscillogram fed by the app detector', () => {
  it('YIN finds the fundamental of a clean frame', () => {
    const estimate = detectPitchYin(frame(440), RATE);
    expect(estimate).not.toBeNull();
    expect(estimate!.frequencyHz).toBeGreaterThan(438);
    expect(estimate!.frequencyHz).toBeLessThan(442);
  });

  it('YIN and MPM agree, which is why the view can trust one number', () => {
    const yin = detectPitchYin(frame(440), RATE)!;
    const mpm = detectPitchMpm(frame(440), RATE)!;
    expect(Math.abs(yin.frequencyHz - mpm.frequencyHz)).toBeLessThan(4);
  });

  it('a locked picture built from the detected frequency stands still', () => {
    const buffer = frame(440);
    const f0 = detectPitchYin(buffer, RATE)!.frequencyHz;
    const samples = toSamples(buffer);
    const first = phaseLockedWaveform(samples, f0);
    const second = phaseLockedWaveform(samples, f0);
    expect(radiusSpread(first)).toBeLessThan(1);
    expect(first).toHaveLength(second.length);
  });

  it('the portrait loop is a circle for a clean tone and not for a rich one', () => {
    const clean = frame(440, 2048 / RATE, 0.3, [1]);
    const rich = frame(440, 2048 / RATE, 0.3, [1, 0.8, 0.6, 0.4]);
    const delayClean = quarterPeriodDelay(detectPitchYin(clean, RATE)!.frequencyHz, RATE);
    const delayRich = quarterPeriodDelay(detectPitchYin(rich, RATE)!.frequencyHz, RATE);
    const cleanSpread = radiusSpread(phasePortrait(toSamples(clean), delayClean));
    const richSpread = radiusSpread(phasePortrait(toSamples(rich), delayRich));
    expect(cleanSpread).toBeLessThan(0.15);
    expect(richSpread).toBeGreaterThan(cleanSpread * 3);
  });

  it('the detector refuses a silent frame, and the view must then draw nothing', () => {
    const silence = new Float32Array(2048);
    expect(detectPitchYin(silence, RATE)).toBeNull();
    // The view is never asked to guess: no frequency, no picture.
    expect(detectPitchMpm(silence, RATE)).toBeNull();
  });

  it('a quiet frame is refused rather than drawn as a flat line', () => {
    const quiet = frame(440, 2048 / RATE, 0.0005);
    expect(detectPitchYin(quiet, RATE)).toBeNull();
  });
});
