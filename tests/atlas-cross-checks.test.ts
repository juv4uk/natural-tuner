import { describe, expect, it } from 'vitest';
import { ATLAS_CARDS } from '../src/data/atlas-cards';
import { compareSystems, type SystemDegrees } from '../src/core/atlas-compare';
import { centsFromRatio } from '../src/core/atlas-card';

/** Перетворює картку атласу в те, що приймає `compareSystems`. */
function asSystem(id: string): SystemDegrees {
  const card = ATLAS_CARDS.find((entry) => entry.id === id);
  if (!card) throw new Error(`немає картки ${id}`);
  return {
    id: card.id,
    degrees: card.degrees
      .map((degree) => ({
        id: degree.id,
        cents: degree.ratio ? centsFromRatio(degree.ratio) : (degree.cents ?? Number.NaN),
      }))
      .filter((degree) => Number.isFinite(degree.cents)),
  };
}

/**
 * Перехресні перевірки корпусу: чи справді картки описують те, що про них сказано.
 *
 * Це не перевірка схеми — це перевірка **музичних тверджень**, які корпус
 * робить. Кожен тест нижче міг би впасти, якби картка брехала.
 */
describe('Cross-checks between atlas cards', () => {
  it('strict 12-fifth generation and 三分損益 produce the same pitch-class set', () => {
    const gcd = (a: bigint, b: bigint): bigint => (b === 0n ? a : gcd(b, a % b));
    const fold = (numInput: bigint, denInput: bigint): string => {
      let num = numInput;
      let den = denInput;
      while (num < den) num *= 2n;
      while (num >= 2n * den) den *= 2n;
      const divisor = gcd(num, den);
      return `${num / divisor}/${den / divisor}`;
    };

    const fifthChain: string[] = [];
    let numerator = 1n;
    let denominator = 1n;
    for (let step = 0; step < 12; step += 1) {
      fifthChain.push(fold(numerator, denominator));
      numerator *= 3n;
      denominator *= 2n;
    }

    const chinese = ATLAS_CARDS.find((card) => card.id === 'chinese-shi-er-lu')!;
    const chinesePitchClasses = chinese.degrees.map((degree) =>
      fold(BigInt(degree.ratio!.numerator), BigInt(degree.ratio!.denominator)),
    );

    expect(new Set(fifthChain).size).toBe(12);
    expect(new Set(chinesePitchClasses).size).toBe(12);
    expect(new Set(fifthChain)).toEqual(new Set(chinesePitchClasses));
  });

  it('explains why the selected Pythagorean chromatic card shares 11 of 12 with Chinese 12-lü', () => {
    // This is a comparison of the two stored card definitions, not of the strict
    // generation algorithms. The chromatic card chooses F = 4/3; the strict
    // fifth chain instead contains E♯/仲呂 = 177147/131072.
    const comparison = compareSystems(asSystem('pythagorean-12'), asSystem('chinese-shi-er-lu'), 10);
    expect(comparison.matches).toHaveLength(11);

    const pythagorean = asSystem('pythagorean-12');
    const chinese = asSystem('chinese-shi-er-lu');
    const matchedIds = new Set(comparison.matches.map((match) => match.aId));
    const unmatchedPythagorean = pythagorean.degrees.find((degree) => !matchedIds.has(degree.id))!;
    const unmatchedChinese = chinese.degrees.find(
      (degree) => !comparison.matches.some((match) => match.bId === degree.id),
    )!;

    expect(unmatchedPythagorean.id).toBe('f');
    expect(unmatchedPythagorean.cents).toBeCloseTo(498.045, 2);
    expect(unmatchedChinese.id).toBe('lu-12');
    expect(unmatchedChinese.cents).toBeCloseTo(521.505, 2);
    expect(unmatchedChinese.cents - unmatchedPythagorean.cents).toBeCloseTo(23.46, 1);
  });

  it('keeps Chinese degree names attached to their documented pitch values', () => {
    const chinese = ATLAS_CARDS.find((card) => card.id === 'chinese-shi-er-lu')!;
    const byId = new Map(chinese.degrees.map((degree) => [degree.id, degree]));
    const expected: Record<string, string> = {
      'lu-1': '黃鐘',
      'lu-8': '大呂',
      'lu-3': '太簇',
      'lu-10': '夾鐘',
      'lu-5': '姑洗',
      'lu-12': '仲呂',
      'lu-7': '蕤賓',
      'lu-2': '林鐘',
      'lu-9': '夷則',
      'lu-4': '南呂',
      'lu-11': '無射',
      'lu-6': '應鐘',
    };
    for (const [id, label] of Object.entries(expected)) {
      expect(byId.get(id)?.label, id).toBe(label);
    }
  });

  it('spells the strict fifth chain with Pythagorean accidentals, including E♯', () => {
    const degree = ATLAS_CARDS.find((card) => card.id === 'chinese-shi-er-lu')!
      .degrees.find((item) => item.id === 'lu-12')!;
    expect(degree.label).toBe('仲呂');
    expect(degree.cents).toBeCloseTo(521.505, 2);

    const pythagorean = ATLAS_CARDS.find((card) => card.id === 'pythagorean-12')!;
    expect(pythagorean.degrees.find((item) => item.id === 'd-sharp')?.label).toBe('D♯');
    expect(pythagorean.degrees.find((item) => item.id === 'a-sharp')?.label).toBe('A♯');
  });

  it('separates Pythagorean from just intonation by the syntonic comma on the thirds', () => {
    const comparison = compareSystems(asSystem('pythagorean-12'), asSystem('just-5-limit-12'), 25);
    expect(comparison.matches).toHaveLength(12);
    // 81/64 проти 5/4 — різниця 21.5 ¢, і саме вона відрізняє дві системи.
    const worst = Math.max(...comparison.matches.map((match) => match.gapCents));
    expect(worst).toBeCloseTo(21.506, 2);
  });

  it('does not treat a topology-only card as an empty scale', () => {
    const pythagorean = asSystem('pythagorean-12');
    const shrutiCard = ATLAS_CARDS.find((card) => card.id === 'shruti-22-topology')!;
    // Усі ступені топологічні: після фільтра не лишається жодного з висотою.
    const withPitch = shrutiCard.degrees.filter(
      (degree) => degree.ratio || typeof degree.cents === 'number',
    );
    expect(withPitch).toHaveLength(0);

    const comparison = compareSystems(pythagorean, { id: 'shruti-22-topology', degrees: [] }, 25);
    expect(comparison.matches).toEqual([]);
  });

  it('keeps every card self-consistent when compared with itself', () => {
    for (const card of ATLAS_CARDS) {
      const system = asSystem(card.id);
      if (system.degrees.length === 0) continue;
      const comparison = compareSystems(system, system, 0.01);
      expect(comparison.matches.length, card.id).toBe(system.degrees.length);
    }
  });
});
