import { describe, expect, it } from 'vitest';
import { rankSeriesFits } from '../src/core/resonance-fit';

const peaks = (...frequencies: number[]) => frequencies.map((frequencyHz) => ({ frequencyHz }));

describe('odd-series hypotheses (issue #169)', () => {
  it('finds the fundamental from 3f, 5f and 7f when f itself is missing', () => {
    // A stopped cylindrical bore excites odd partials; the reed can leave the
    // fundamental below the peak threshold. Looking only at the peaks would put
    // the answer at 3f, a twelfth too high.
    const fits = rankSeriesFits(peaks(600, 1000, 1400));
    expect(fits[0]!.fundamentalHz).toBeCloseTo(200, 6);
    expect(fits[0]!.matched).toBe(3);
    expect(fits[0]!.fundamentalObserved).toBe(false);
  });

  it('marks the fundamental as observed when the peak is there', () => {
    const fits = rankSeriesFits(peaks(200, 600, 1000, 1400));
    expect(fits[0]!.fundamentalHz).toBeCloseTo(200, 6);
    expect(fits[0]!.fundamentalObserved).toBe(true);
  });

  it('does not turn a small detune into a crowd of near-duplicates', () => {
    // Three peaks within a few cents of the ideal must collapse into one
    // hypothesis, not one per peak per partial.
    const fits = rankSeriesFits(peaks(600.4, 999.6, 1401.2));
    const near = fits.filter(
      (fit) => Math.abs(1200 * Math.log2(fit.fundamentalHz / 200)) < 20,
    );
    expect(near.length).toBe(1);
  });

  it('ignores even partials, which a cylindrical bore does not produce', () => {
    // 400 and 800 are even harmonics of 200: they must not count as matches for
    // the odd series, or the ranking would reward the wrong explanation.
    const fits = rankSeriesFits(peaks(200, 400, 800));
    expect(fits[0]!.matched).toBeLessThan(3);
  });

  it('keeps candidates inside the plausible register', () => {
    const fits = rankSeriesFits(peaks(600, 1000, 1400), {
      minFundamentalHz: 150,
      maxFundamentalHz: 250,
    });
    for (const fit of fits) {
      expect(fit.fundamentalHz).toBeGreaterThanOrEqual(150);
      expect(fit.fundamentalHz).toBeLessThanOrEqual(250);
    }
  });

  it('refuses a nonsensical range instead of returning nothing', () => {
    expect(() => rankSeriesFits(peaks(200), { minFundamentalHz: 500, maxFundamentalHz: 100 }))
      .toThrow(RangeError);
  });

  it('returns nothing for an empty spectrum', () => {
    expect(rankSeriesFits([])).toEqual([]);
  });

  it('does not claim the evidence is strong: hasEnoughEvidence still decides', () => {
    // Two matches is a coincidence, not a proof, and the ranking must not
    // launder it into one.
    const fits = rankSeriesFits(peaks(600, 1000));
    expect(fits[0]!.matched).toBe(2);
  });
});
