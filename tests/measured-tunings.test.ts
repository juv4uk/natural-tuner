import { describe, expect, it } from 'vitest';
import { centsGap } from '../src/core/atlas-compare';
import {
  GAMELAN_OCTAVE,
  PELOG_NINE_EDO,
  SLENDRO_STEP,
  octaveWithinTolerance,
  slendroDeviation,
} from '../src/data/measured-tunings';

describe('sléndro: виміряні кроки у десяти шкалах Figure 1', () => {
  it('повідомляє діапазон 214–275 ¢ для G.1–G.10, а не для 76 повних ансамблів', () => {
    expect(SLENDRO_STEP.sampleCount).toBe(10);
    expect(SLENDRO_STEP.sampleUnit).toContain('G.1–G.10');
    expect(SLENDRO_STEP.minCents).toBe(214);
    expect(SLENDRO_STEP.maxCents).toBe(275);
  });

  it('відхилення від рівномірного ідеалу 240 ¢ становлять −26…+35 ¢', () => {
    expect(slendroDeviation(SLENDRO_STEP.minCents)).toBe(-26);
    expect(slendroDeviation(SLENDRO_STEP.maxCents)).toBe(35);
  });

  it('явно показує, що верхній крок 275 ¢ лежить рівно на межі 25 ¢ від 300 ¢', () => {
    const toMinorThird = centsGap(275, 300);
    const toMajorSecond = centsGap(275, 200);
    expect(toMinorThird).toBeCloseTo(25, 6);
    expect(toMajorSecond).toBeCloseTo(75, 6);
    // Функція має inclusive-семантику: на самій межі значення проходить поріг.
    expect(toMinorThird <= 25).toBe(true);
    expect(toMinorThird < 25).toBe(false);
  });

  it('не перетворює порівняльний еталон 1200 ¢ на мінімум вибірки', () => {
    expect(GAMELAN_OCTAVE.referenceCents).toBe(1200);
    expect(GAMELAN_OCTAVE.countAboveReference).toBe(7);
    expect(GAMELAN_OCTAVE.sampleCount).toBe(10);
    expect(GAMELAN_OCTAVE.maxCents).toBe(1231);
    expect(GAMELAN_OCTAVE.maxSampleId).toBe('G.9');
  });
});

describe('октава: результат залежить від обраного аналітиком порога', () => {
  it('1231 ¢ не проходить 25 ¢, але проходить 40 ¢', () => {
    expect(octaveWithinTolerance(1231, 25)).toBe(false);
    expect(octaveWithinTolerance(1231, 40)).toBe(true);
    expect(octaveWithinTolerance(1231, 31)).toBe(true);
  });

  it('відхиляє невалідні пороги замість мовчазного порівняння', () => {
    expect(() => octaveWithinTolerance(1231, -1)).toThrow(RangeError);
    expect(() => octaveWithinTolerance(Number.NaN, 25)).toThrow(RangeError);
  });
});

describe('pélog і 9-EDO: гіпотеза, не факт', () => {
  it('теоретичний крок 9-EDO = 133,33 ¢, а наведений ≈133 ¢', () => {
    expect(PELOG_NINE_EDO.theoreticalSingleStep).toBeCloseTo(133.333, 3);
    expect(centsGap(PELOG_NINE_EDO.singleStepCents, PELOG_NINE_EDO.theoreticalSingleStep)).toBeLessThan(1);
  });

  it('подвійний крок ≈267 ¢ є близьким до двох кроків 9-EDO', () => {
    expect(PELOG_NINE_EDO.doubleStepCents).toBeCloseTo(PELOG_NINE_EDO.theoreticalSingleStep * 2, 0);
  });

  it('не змішує pélog hypothesis із десятьма sléndro scales', () => {
    expect(PELOG_NINE_EDO.source).toContain('окремого корпусу');
  });
});
