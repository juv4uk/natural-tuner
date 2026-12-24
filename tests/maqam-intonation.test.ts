import { describe, expect, it } from 'vitest';
import { centsFromRatio } from '../src/core/atlas-card';
import {
  BAYYATI_SIKAH,
  RAST_THIRD,
  RAST_THIRD_MEASURED,
  SAFI_AL_DIN_TETRACHORD,
  measuredSpreadCents,
  theoryDisagreementCents,
  theoryWithinMeasured,
} from '../src/data/maqam-intonation';

describe('той самий макам, дві записані теорії', () => {
  it('арабська терція 350 ¢, турецька 386,31 ¢', () => {
    const arabic = RAST_THIRD.find((value) => value.tradition === 'арабська')!;
    const turkish = RAST_THIRD.find((value) => value.tradition === 'турецька')!;
    expect(arabic.cents).toBe(350);
    expect(turkish.cents).toBeCloseTo(386.31, 2);
  });

  it('турецька — це рівно чиста 5/4', () => {
    const turkish = RAST_THIRD.find((value) => value.tradition === 'турецька')!;
    expect(turkish.cents).toBeCloseTo(centsFromRatio({ numerator: 5, denominator: 4 }), 2);
  });

  it('розбіжність двох теорій — 36,31 цента', () => {
    expect(theoryDisagreementCents()).toBeCloseTo(36.31, 2);
  });
});

describe('практика й теорія: що в що попадає', () => {
  it('виміряний діапазон — 340–365 ¢, тобто 25 центів', () => {
    expect(RAST_THIRD_MEASURED.minCents).toBe(340);
    expect(RAST_THIRD_MEASURED.maxCents).toBe(365);
    expect(measuredSpreadCents()).toBe(25);
  });

  it('арабська теорія 350 ¢ попадає у виміряне', () => {
    expect(theoryWithinMeasured(350)).toBe(true);
  });

  it('турецька теорія 386 ¢ НЕ попадає у виміряне для Rast', () => {
    expect(theoryWithinMeasured(386.31)).toBe(false);
  });

  it('розбіжність теорій БІЛЬША за розкид практики', () => {
    // Це головний результат: дві записані теорії одного макаму розходяться
    // сильніше (36 ¢), ніж гуляє жива практика навколо однієї з них (25 ¢).
    expect(theoryDisagreementCents()).toBeGreaterThan(measuredSpreadCents());
  });
});

describe('чи є просте відношення поблизу 350', () => {
  it('11/9 = 347,4 ¢ — за 2,6 цента від арабських 350', () => {
    const ratio = centsFromRatio({ numerator: 11, denominator: 9 });
    expect(ratio).toBeCloseTo(347.4, 1);
    expect(Math.abs(350 - ratio)).toBeCloseTo(2.6, 1);
  });

  it('але 11/9 також у межах виміряного — тобто воно не доведене', () => {
    // Збіг із теорією не доводить, що музиканти рахують саме так: діапазон
    // 340–365 ¢ вміщає і 347,4, і 350, і ще кілька кандидатів.
    expect(theoryWithinMeasured(centsFromRatio({ numerator: 11, denominator: 9 }))).toBe(true);
  });
});

describe('середньовічна теорія Сафі ад-Діна', () => {
  it('ставить нейтральну терцію на 369 ¢', () => {
    expect(SAFI_AL_DIN_TETRACHORD.steps[2]).toBe(369);
  });

  it('це вище за верхню межу сучасної виміряної практики', () => {
    // 369 > 365: теорія XIII століття не описує те, що міряють сьогодні.
    expect(SAFI_AL_DIN_TETRACHORD.steps[2]).toBeGreaterThan(RAST_THIRD_MEASURED.maxCents);
  });

  it('і лежить між арабськими 350 і турецькими 386', () => {
    const value = SAFI_AL_DIN_TETRACHORD.steps[2]!;
    expect(value).toBeGreaterThan(350);
    expect(value).toBeLessThan(386.31);
  });
});

describe('Bayyati: висота ступеня залежить від макаму, не від ноти', () => {
  it('заявлена й типова межі sikah у Bayyati — 135–145 ¢ над dukah', () => {
    expect(BAYYATI_SIKAH.minCents).toBe(135);
    expect(BAYYATI_SIKAH.maxCents).toBe(145);
    expect(BAYYATI_SIKAH.typicalMin).toBe(135);
    expect(BAYYATI_SIKAH.typicalMax).toBe(145);
  });

  it('це нижче, ніж та сама нота в Rast', () => {
    // Marcus: та сама нота sikah у Rast вища, ніж у Bayyati.
    expect(BAYYATI_SIKAH.typicalMax).toBeLessThan(RAST_THIRD_MEASURED.minCents);
  });
});
