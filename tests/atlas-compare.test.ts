import { describe, expect, it } from 'vitest';
import { centsGap, compareSystems, foldToOctave, sharedDegrees, type SystemDegrees } from '../src/core/atlas-compare';
import { centsFromRatio } from '../src/core/atlas-card';
import { buildProfilesById } from '../src/data/profiles';

const profiles = buildProfilesById(440);

function fromProfile(id: string): SystemDegrees {
  const profile = profiles.get(id)!;
  const base = profile.notes[0]!.frequencyHz;
  return {
    id: profile.id,
    label: profile.name,
    degrees: profile.notes.map((note) => ({
      id: note.id,
      label: note.label,
      cents: 1200 * Math.log2(note.frequencyHz / base),
    })),
  };
}

const fiveLimit = fromProfile('a-chromatic-5-limit');
const pythagorean = fromProfile('c-major-pythagorean');

const tet: SystemDegrees = {
  id: '12-tet',
  label: 'Рівномірна 12',
  degrees: Array.from({ length: 12 }, (_, index) => ({
    id: `tet-${index}`,
    label: `${index * 100} ¢`,
    cents: index * 100,
  })),
};

const shiErLu: SystemDegrees = {
  id: 'shi-er-lu',
  label: '十二律',
  degrees: [
    [1, 1], [3, 2], [9, 8], [27, 16], [81, 64], [243, 128],
    [729, 512], [2187, 2048], [6561, 4096], [19683, 16384], [59049, 32768], [177147, 131072],
  ].map(([numerator, denominator], index) => ({
    id: `lu-${index}`,
    label: `люй ${index}`,
    cents: centsFromRatio({ numerator: numerator!, denominator: denominator! }),
  })),
};

describe('згортання в октаву', () => {
  it('тримає висоту в межах [0, 1200)', () => {
    expect(foldToOctave(0)).toBe(0);
    expect(foldToOctave(1200)).toBe(0);
    expect(foldToOctave(-100)).toBeCloseTo(1100, 9);
    expect(foldToOctave(2500)).toBeCloseTo(100, 9);
  });

  it('різниця між висотами не залежить від октави', () => {
    // Октава — це 1200 ¢, а не 700: 700 і 1900 різняться рівно на октаву.
    expect(centsGap(700, 1900)).toBeCloseTo(0, 9);
    expect(centsGap(100, 1100)).toBeCloseTo(200, 9);
  });
});

describe('зіставлення двох систем', () => {
  it('не використовує один ступінь двічі', () => {
    const result = compareSystems(tet, tet, 10);
    const usedIds = result.matches.map((match) => match.aId);
    expect(new Set(usedIds).size).toBe(usedIds.length);
  });

  it('допуск керує кількістю збігів', () => {
    const tight = compareSystems(fiveLimit, pythagorean, 5);
    const loose = compareSystems(fiveLimit, pythagorean, 40);
    expect(loose.matches.length).toBeGreaterThanOrEqual(tight.matches.length);
  });

  it('відмовляється від недодатного допуску', () => {
    expect(() => compareSystems(tet, tet, 0)).toThrow(RangeError);
  });
});

describe('спільна структура чотирьох систем', () => {
  const systems = [fiveLimit, pythagorean, tet, shiErLu];

  it('сім висот є в усіх чотирьох', () => {
    const shared = sharedDegrees(systems, 25);
    expect(shared).toHaveLength(7);
    expect(shared.map((entry) => Math.round(entry.cents))).toEqual([0, 204, 386, 498, 702, 884, 1088]);
  });

  it('квінта 702 ¢ і кварта 498 ¢ — у кожній системі', () => {
    const shared = sharedDegrees(systems, 25).map((entry) => entry.cents);
    expect(shared.some((cents) => Math.abs(cents - 701.955) < 2)).toBe(true);
    expect(shared.some((cents) => Math.abs(cents - 498.045) < 2)).toBe(true);
  });
});

describe('головний результат: 十二律 структурно піфагорійська', () => {
  it('піфагорійська ближча до 十二律, ніж до 5-limit', () => {
    const toChinese = compareSystems(pythagorean, shiErLu, 25);
    const toFiveLimit = compareSystems(pythagorean, fiveLimit, 25);
    // 3,4 ¢ проти 8,1 ¢ — дві незалежні традиції збудували ту саму структуру.
    expect(toChinese.meanGapCents).toBeLessThan(toFiveLimit.meanGapCents);
    expect(toChinese.meanGapCents).toBeLessThan(5);
    expect(toFiveLimit.meanGapCents).toBeGreaterThan(7);
  });

  it('розходяться терції, а не квінти', () => {
    const pythagoreanThird = centsFromRatio({ numerator: 81, denominator: 64 });
    const justThird = centsFromRatio({ numerator: 5, denominator: 4 });
    expect(pythagoreanThird - justThird).toBeCloseTo(21.51, 2);
    // Це і є синтонічна кома 81/80.
    expect(centsFromRatio({ numerator: 81, denominator: 80 })).toBeCloseTo(21.51, 2);

    const pythagoreanFifth = centsFromRatio({ numerator: 3, denominator: 2 });
    expect(Math.abs(pythagoreanFifth - 702)).toBeLessThan(1);
  });
});

describe('рівномірна темперація псує терцію, а не квінту', () => {
  it('похибка квінти менша за 2 ¢, похибка терції — понад 13 ¢', () => {
    const fifthError = Math.abs(700 - centsFromRatio({ numerator: 3, denominator: 2 }));
    const thirdError = Math.abs(400 - centsFromRatio({ numerator: 5, denominator: 4 }));
    expect(fifthError).toBeCloseTo(1.955, 2);
    expect(thirdError).toBeCloseTo(13.686, 2);
    expect(thirdError).toBeGreaterThan(fifthError * 6);
  });

  it('мала терція розстроєна ще сильніше, і в інший бік', () => {
    const minorThird = centsFromRatio({ numerator: 6, denominator: 5 });
    expect(300 - minorThird).toBeCloseTo(-15.641, 2);
  });
});
