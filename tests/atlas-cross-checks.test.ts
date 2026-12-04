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
  it('shows that the two fifth-chain systems are not identical', () => {
    // Спокусливо сказати, що піфагорійський стрій і дванадцять люй тотожні:
    // обидва будуються квінтовим ланцюгом. Вони не тотожні — і різниця рівно
    // в одну кому.
    const comparison = compareSystems(asSystem('pythagorean-12'), asSystem('chinese-shi-er-lu'), 10);

    expect(comparison.matches).toHaveLength(11);

    const pythagorean = asSystem('pythagorean-12');
    const chinese = asSystem('chinese-shi-er-lu');
    const matchedIds = new Set(comparison.matches.map((match) => match.aId));

    const unmatchedPythagorean = pythagorean.degrees.find((degree) => !matchedIds.has(degree.id))!;
    const unmatchedChinese = chinese.degrees.find(
      (degree) => !comparison.matches.some((match) => match.bId === degree.id),
    )!;

    // F у піфагорійській хроматичній гамі проти 仲呂 у дванадцяти люй.
    expect(unmatchedPythagorean.cents).toBeCloseTo(498.045, 2);
    expect(unmatchedChinese.cents).toBeCloseTo(521.505, 2);
    expect(unmatchedChinese.cents - unmatchedPythagorean.cents).toBeCloseTo(23.46, 1);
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
