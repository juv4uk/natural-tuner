import { describe, expect, it } from 'vitest';
import { adjacentSteps } from '../src/core/scale-steps';
import { buildProfile } from '../src/core/scale';
import { profileDefinitions } from '../src/data/profiles';

function profileOf(id: string) {
  return buildProfile(profileDefinitions.find((item) => item.id === id)!, 432);
}

describe('кроки між сусідніми нотами', () => {
  it('показує нерівність 5-граничного хроматизму', () => {
    // Той самий факт, який видно на циферблаті як «купки», але в центах:
    // хроматичний півтон 25/24 вузький, а 27/25 між A# і B — широкий.
    const { steps, narrowestCents, widestCents, ratio, uneven } =
      adjacentSteps(profileOf('a-chromatic-5-limit').notes);

    expect(uneven).toBe(true);
    expect(narrowestCents).toBeCloseTo(70.67, 1);
    expect(widestCents).toBeCloseTo(133.24, 1);
    expect(ratio).toBeCloseTo(1.885, 2);

    const aSharpToB = steps.find((step) => step.fromId === 'as3' && step.toId === 'b3');
    expect(aSharpToB?.cents).toBeCloseTo(133.24, 1);
  });

  it('сума кроків дорівнює октаві', () => {
    for (const definition of profileDefinitions) {
      const profile = buildProfile(definition, 432);
      const oneOctave = profile.notes.every((note) => note.centsFromTonic <= 1200.001);
      const { steps } = adjacentSteps(profile.notes);
      if (steps.length === 0 || !oneOctave) continue;
      const total = steps.reduce((sum, step) => sum + step.cents, 0);
      expect(total, definition.id).toBeCloseTo(1200, 6);
    }
  });

  it('не рахує альтернативи за ноти гами', () => {
    // 16/15 і 25/24 — дві інтонації півтону, а не два кроки. Якщо їх включити,
    // таблиця покаже 41-центовий «крок», якого в гами немає.
    const profile = profileOf('c-major-5-limit-chromatic');
    const withoutAlternatives = adjacentSteps(profile.notes);
    const withAlternatives = adjacentSteps(profile.notes, { includeAlternatives: true });
    expect(withAlternatives.steps.length).toBeGreaterThan(withoutAlternatives.steps.length);
    expect(withoutAlternatives.narrowestCents).toBeGreaterThan(60);
  });

  it('на рівномірному строї не вважає профіль нерівним', () => {
    // Контрольна точка: якби ми позначили нерівність завжди, тест нічого не вартий.
    const even = buildProfile({
      id: 'even-check',
      name: 'even',
      description: 'test',
      tonicLabel: 'A4',
      anchor: { numerator: 1, denominator: 1 },
      source: 'test',
      notes: Array.from({ length: 12 }, (_, index) => ({
        id: `n${index}`,
        degree: `${index}`,
        label: `n${index}`,
        octave: 4,
        ratio: { numerator: 1, denominator: 1 },
        context: 'test',
      })),
    }, 432);
    // Підмінюємо положення на рівномірні, лишивши все інше.
    const evenNotes = even.notes.map((note, index) => ({ ...note, centsFromTonic: index * 100 }));
    const summary = adjacentSteps(evenNotes);
    expect(summary.uneven).toBe(false);
    expect(summary.ratio).toBeCloseTo(1, 6);
  });

  it('відхиляє ноти без скінченного положення', () => {
    const profile = profileOf('c-major-5-limit');
    const broken = [{ ...profile.notes[0]!, centsFromTonic: Number.NaN }];
    expect(() => adjacentSteps(broken)).toThrow(TypeError);
  });

  it('не падає на профілі з однією нотою', () => {
    const profile = profileOf('c-major-5-limit');
    const single = adjacentSteps([profile.notes[0]!]);
    expect(single.steps).toEqual([]);
    expect(single.uneven).toBe(false);
  });
});
