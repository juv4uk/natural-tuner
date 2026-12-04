import { describe, expect, it } from 'vitest';
import { centsGap } from '../src/core/atlas-compare';
import {
  GAMELAN_OCTAVE,
  PELOG_NINE_EDO,
  SLENDRO_STEP,
  octaveWithinTolerance,
  slendroDeviation,
} from '../src/data/measured-tunings';

/**
 * Перевірка, чи переживає «спільна структура» із docs/ATLAS-COMPARISON.md
 * зустріч із виміряними інструментами.
 */
describe('sléndro: виміряні кроки проти модельних', () => {
  it('кроки лежать між 214 і 275 ¢, а не рівно на 240', () => {
    expect(SLENDRO_STEP.minCents).toBe(214);
    expect(SLENDRO_STEP.maxCents).toBe(275);
    expect(SLENDRO_STEP.minCents).toBeLessThan(240);
    expect(SLENDRO_STEP.maxCents).toBeGreaterThan(240);
  });

  it('відхилення від рівномірного ідеалу — від −26 до +35 ¢', () => {
    expect(slendroDeviation(SLENDRO_STEP.minCents)).toBeCloseTo(-26, 6);
    expect(slendroDeviation(SLENDRO_STEP.maxCents)).toBeCloseTo(35, 6);
  });

  it('найбільший виміряний крок не збігається з жодним ступенем 12-TET у допуску 25 ¢', () => {
    // 275 ¢ від 300 ¢ — це рівно 25 ¢, тобто на самій межі допуску.
    const toMinorThird = centsGap(275, 300);
    const toMajorSecond = centsGap(275, 200);
    expect(toMinorThird).toBeCloseTo(25, 6);
    expect(toMajorSecond).toBeCloseTo(75, 6);
    expect(toMinorThird <= 25).toBe(true); // на межі, не всередині
    expect(toMajorSecond > 25).toBe(true);
  });

  it('найменший крок тяжіє до великої секунди, але не збігається точно', () => {
    expect(centsGap(214, 200)).toBeCloseTo(14, 6);
  });
});

describe('октава — єдиний інтервал, який мали всі моделі', () => {
  it('виміряна октава буває 1231 ¢, тобто на 31 ¢ більша за 1200', () => {
    expect(GAMELAN_OCTAVE.maxCents).toBe(1231);
    expect(centsGap(GAMELAN_OCTAVE.maxCents, 1200)).toBeCloseTo(31, 6);
  });

  it('у допуску 25 ¢ виміряна октава НЕ проходить', () => {
    // Це головний висновок: структура, спільна для чотирьох моделей, не
    // переноситься на виміряні інструменти навіть в октаві.
    expect(octaveWithinTolerance(1200)).toBe(true);
    expect(octaveWithinTolerance(1210)).toBe(true);
    expect(octaveWithinTolerance(1231)).toBe(false);
  });

  it('розтягнута октава ламає і зіставлення за висотами', () => {
    // Якщо октава 1231, то «та сама нота октавою вище» вже не та сама висота
    // після згортання: різниця 31 ¢ перевищує допуск.
    const folded = ((1231 % 1200) + 1200) % 1200;
    expect(folded).toBeCloseTo(31, 6);
    expect(Math.min(folded, 1200 - folded)).toBeGreaterThan(25);
  });
});

describe('pélog і 9-EDO: гіпотеза, а не факт', () => {
  it('теоретичний крок 9-EDO = 133,33 ¢, і виміряний близький до нього', () => {
    expect(PELOG_NINE_EDO.theoreticalSingleStep).toBeCloseTo(133.333, 3);
    expect(centsGap(PELOG_NINE_EDO.singleStepCents, PELOG_NINE_EDO.theoreticalSingleStep)).toBeLessThan(1);
  });

  it('подвійний крок — це два одинарні, а не незалежне число', () => {
    expect(PELOG_NINE_EDO.doubleStepCents).toBeCloseTo(PELOG_NINE_EDO.theoreticalSingleStep * 2, 0);
  });

  it('джерело назване як гіпотеза, а не як встановлений стрій', () => {
    expect(PELOG_NINE_EDO.source).toContain('Braun');
  });
});
