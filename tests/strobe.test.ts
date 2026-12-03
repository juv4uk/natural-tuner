import { describe, expect, it } from 'vitest';
import {
  DISPLAY_FPS,
  IN_TUNE_CENTS,
  STRIPE_PERIOD_PX,
  aliasingLimitCents,
  strobeCaption,
  strobeFrame,
} from '../src/core/strobe';

const REF = 123.47; // B2, the note on the phone in the video

describe('Strobe display', () => {
  it('stands still when the note is in tune', () => {
    const frame = strobeFrame(REF, REF, 1000);
    expect(frame.direction).toBe(0);
    expect(frame.offsetPx).toBe(0);
    expect(frame.visible).toBe(false);
    expect(strobeCaption(frame)).toBe('у цілі');
  });

  it('drifts with the frequency difference, not with the cents', () => {
    // This is the crux the first version got wrong: R = |f − f₀| periods per
    // second. One cent at 123 Hz is a fifth of the speed of one cent at 880 Hz.
    const low = strobeFrame(REF * 2 ** (1 / 1200), REF, 1000);
    const highRef = 880;
    const high = strobeFrame(highRef * 2 ** (1 / 1200), highRef, 1000);
    expect(low.driftPeriodsPerSecond).toBeCloseTo(REF * (2 ** (1 / 1200) - 1), 4);
    expect(high.driftPeriodsPerSecond / low.driftPeriodsPerSecond).toBeCloseTo(highRef / REF, 0);
  });

  it('goes sharp for a high note and flat for a low one', () => {
    expect(strobeFrame(REF + 2, REF, 100).direction).toBe(1);
    expect(strobeFrame(REF - 2, REF, 100).direction).toBe(-1);
  });

  it('puts the aliasing limit where the physics puts it', () => {
    // c = 1731·(fps/2)/f₀ at gear 1: 421 cents at 123 Hz, 59 at 880 Hz.
    expect(aliasingLimitCents(REF)).toBeCloseTo(421, 0);
    expect(aliasingLimitCents(880)).toBeCloseTo(59, 0);
  });

  it('halves the safe range for every doubling of the gear', () => {
    // Gear 4 is how a high note is made readable again.
    expect(aliasingLimitCents(880, { gear: 4 })).toBeCloseTo(aliasingLimitCents(880) / 4, 6);
  });

  it('says when it is past the range instead of showing a wrong direction', () => {
    const far = strobeFrame(REF * 2 ** (600 / 1200), REF, 1000);
    expect(far.aliased).toBe(true);
    expect(strobeCaption(far)).toContain('за межею показу');
  });

  it('keeps the offset inside one stripe period', () => {
    for (const ms of [100, 1000, 5000, 60000]) {
      const frame = strobeFrame(REF + 3, REF, ms);
      expect(frame.offsetPx).toBeGreaterThanOrEqual(0);
      expect(frame.offsetPx).toBeLessThan(STRIPE_PERIOD_PX);
    }
  });

  it('moves the same distance per second regardless of frame rate', () => {
    // Same elapsed time, same travel: a 120 Hz phone must not look different.
    const a = strobeFrame(REF + 3, REF, 250);
    const b = strobeFrame(REF + 3, REF, 250, { fps: 120 });
    expect(a.offsetPx).toBeCloseTo(b.offsetPx, 9);
    // But the safe range doubles, because the pattern is sampled twice as often.
    expect(b.limitCents).toBeCloseTo(a.limitCents * 2, 6);
  });

  it('does not claim motion it cannot show', () => {
    const tiny = strobeFrame(REF * 2 ** (IN_TUNE_CENTS / 2 / 1200), REF, 1000);
    expect(tiny.visible).toBe(false);
    expect(tiny.direction).toBe(0);
  });

  it('survives a missing signal without drawing nonsense', () => {
    const frame = strobeFrame(Number.NaN, REF, 1000);
    expect(frame.direction).toBe(0);
    expect(frame.offsetPx).toBe(0);
    expect(frame.visible).toBe(false);
  });

  it('refuses a nonsense reference instead of returning infinity', () => {
    expect(() => aliasingLimitCents(0)).toThrow(RangeError);
    expect(() => aliasingLimitCents(REF, { gear: 0 })).toThrow(RangeError);
  });

  it('defaults to a 60 Hz display, which is what the browser gives', () => {
    expect(DISPLAY_FPS).toBe(60);
  });
});
