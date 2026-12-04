import { describe, expect, it } from 'vitest';
import {
  coverage,
  nearestTheoryDistance,
  pointInRange,
  rangeOverlap,
  rangeOverlapFraction,
  rangeWidth,
} from '../src/core/atlas-ranges';
import { RAST_THIRD, RAST_THIRD_MEASURED, SAFI_AL_DIN_TETRACHORD } from '../src/data/maqam-intonation';
import { GAMELAN_OCTAVE, SLENDRO_STEP } from '../src/data/measured-tunings';

describe('основи діапазонів', () => {
  it('ширина і попадання точки', () => {
    expect(rangeWidth({ minCents: 340, maxCents: 365 })).toBe(25);
    expect(pointInRange(350, { minCents: 340, maxCents: 365 })).toBe(true);
    expect(pointInRange(340, { minCents: 340, maxCents: 365 })).toBe(true);
    expect(pointInRange(365, { minCents: 340, maxCents: 365 })).toBe(true);
    expect(pointInRange(386.31, { minCents: 340, maxCents: 365 })).toBe(false);
  });

  it('перекриття діапазонів', () => {
    expect(rangeOverlap({ minCents: 340, maxCents: 365 }, { minCents: 350, maxCents: 380 })).toBe(15);
    expect(rangeOverlap({ minCents: 340, maxCents: 365 }, { minCents: 400, maxCents: 420 })).toBe(0);
  });

  it('частка перекриття не винагороджує за саму ширину', () => {
    const narrow = { minCents: 340, maxCents: 365 };
    const wide = { minCents: 210, maxCents: 490 };
    // Широкий діапазон містить вузький, але Жаккар дає 25/280, а не 1.
    expect(rangeOverlapFraction(narrow, wide)).toBeCloseTo(25 / 280, 4);
  });

  it('точка всередині точки дає 1, точка поза точкою — 0', () => {
    expect(rangeOverlapFraction({ minCents: 350, maxCents: 350 }, { minCents: 350, maxCents: 350 })).toBe(1);
    expect(rangeOverlapFraction({ minCents: 350, maxCents: 350 }, { minCents: 400, maxCents: 400 })).toBe(0);
  });

  it('відкидає перевернуті й порожні вхідні дані', () => {
    expect(() => rangeWidth({ minCents: 400, maxCents: 300 })).toThrow(RangeError);
    expect(() => coverage([], { minCents: 0, maxCents: 100 })).toThrow(RangeError);
  });
});

describe('скільки теорій традиції описують її практику', () => {
  it('макам Rast: з трьох тверджень попадає одне', () => {
    const theories = [350, 386.31, SAFI_AL_DIN_TETRACHORD.steps[2]!];
    const result = coverage(theories, RAST_THIRD_MEASURED);
    expect(result.inside).toEqual([350]);
    expect(result.outside).toEqual([386.31, 369]);
    expect(result.coveredFraction).toBeCloseTo(1 / 3, 6);
  });

  it('найближча хибна теорія схиблює на 4 центи, дальша — на 21', () => {
    // 369 вище за 365 на 4 ¢; 386,31 вище на 21,31 ¢.
    expect(nearestTheoryDistance([369], RAST_THIRD_MEASURED)).toBeCloseTo(4, 6);
    expect(nearestTheoryDistance([386.31], RAST_THIRD_MEASURED)).toBeCloseTo(21.31, 2);
  });

  it('турецька кодифікація не описує жодного виміряного значення Rast', () => {
    const turkish = RAST_THIRD.find((value) => value.tradition === 'турецька')!;
    expect(pointInRange(turkish.cents, RAST_THIRD_MEASURED)).toBe(false);
  });

  it('дзвони: обидві заявлені терції попадають у широкий виміряний розкид', () => {
    const bells = { minCents: 210, maxCents: 490 };
    const result = coverage([300, 400], bells);
    expect(result.inside).toEqual([300, 400]);
    expect(result.coveredFraction).toBe(1);
  });

  it('гамелан: модель 240 попадає у виміряні кроки', () => {
    expect(pointInRange(240, SLENDRO_STEP)).toBe(true);
    expect(coverage([240], SLENDRO_STEP).coveredFraction).toBe(1);
  });

  it('октава: модель 1200 попадає у виміряне, а виміряний максимум вище', () => {
    // У `main` структура змінилася на AboveReferenceObservation: тепер є опорне
    // значення (1200) і максимум (1231), а не min/max.
    const measured = { minCents: GAMELAN_OCTAVE.referenceCents, maxCents: GAMELAN_OCTAVE.maxCents };
    expect(pointInRange(1200, measured)).toBe(true);
    expect(measured.maxCents - measured.minCents).toBe(31);
    expect(nearestTheoryDistance([1200], measured)).toBe(0);
  });
});
