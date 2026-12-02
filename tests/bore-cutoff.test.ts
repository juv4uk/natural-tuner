import { describe, expect, it } from 'vitest';
import { cutoffFrequencyHz, speedOfSound } from '../src/core/bore';

/**
 * Частота відсікання: межа, вище якої отвори перестають керувати висотою.
 *
 * Це **оцінка** за наближенням Бенада, і вона чутлива до того, як прочитати
 * `s` — половину кроку чи повний крок між отворами. Опубліковані приклади
 * різняться саме через це, тому тести фіксують значення **цієї** реалізації з
 * явно названим `halfSpacingM`, а не «правильне число з літератури».
 *
 * Головне, що варто бачити: для каналу 25,2 мм з отворами 10 мм і кроком 40 мм
 * відсікання лежить близько 1 кГц, а верхній режим нашого інструмента — 705 Гц.
 * Тобто запас є, але невеликий, і він тане разом зі зменшенням отворів.
 */

const BORE_RADIUS_M = 0.0126;
const WALL_M = 0.0034;
const SPEED = speedOfSound(20);

const fc = (holeDiameterMm: number, spacingMm: number): number =>
  cutoffFrequencyHz({
    boreRadiusM: BORE_RADIUS_M,
    holeRadiusM: holeDiameterMm / 2000,
    wallThicknessM: WALL_M,
    halfSpacingM: spacingMm / 2000,
    speedOfSoundMps: SPEED,
  });

describe('частота відсікання', () => {
  it('для отворів 8 мм і кроку 40 мм дає ≈874 Гц', () => {
    expect(fc(8, 40)).toBeCloseTo(874, -1);
  });

  it('для 10 мм і 40 мм — ≈1015 Гц', () => {
    expect(fc(10, 40)).toBeCloseTo(1015, -1);
  });

  it('для 12 мм і 40 мм — ≈1142 Гц', () => {
    expect(fc(12, 40)).toBeCloseTo(1142, -1);
  });

  it('більший отвір піднімає відсікання', () => {
    expect(fc(12, 40)).toBeGreaterThan(fc(10, 40));
    expect(fc(10, 40)).toBeGreaterThan(fc(8, 40));
  });

  it('густіший крок піднімає відсікання', () => {
    expect(fc(10, 30)).toBeGreaterThan(fc(10, 40));
    expect(fc(10, 40)).toBeGreaterThan(fc(10, 50));
  });

  it('товща стінка знижує відсікання', () => {
    const thin = cutoffFrequencyHz({
      boreRadiusM: BORE_RADIUS_M,
      holeRadiusM: 0.005,
      wallThicknessM: 0.002,
      halfSpacingM: 0.02,
      speedOfSoundMps: SPEED,
    });
    const thick = cutoffFrequencyHz({
      boreRadiusM: BORE_RADIUS_M,
      holeRadiusM: 0.005,
      wallThicknessM: 0.008,
      halfSpacingM: 0.02,
      speedOfSoundMps: SPEED,
    });
    expect(thick).toBeLessThan(thin);
  });

  it('верхній режим інструмента (705 Гц) лишається нижче відсікання', () => {
    // Якщо це колись перестане бути правдою для типових 10 мм отворів, тест
    // скаже про це раніше, ніж гравець.
    expect(705.5).toBeLessThan(fc(10, 40));
    expect(fc(10, 40) / 705.5).toBeGreaterThan(1.3);
  });

  it('відмовляє на безглуздій геометрії', () => {
    expect(() =>
      cutoffFrequencyHz({
        boreRadiusM: 0,
        holeRadiusM: 0.005,
        wallThicknessM: WALL_M,
        halfSpacingM: 0.02,
      }),
    ).toThrow(RangeError);
    expect(() =>
      cutoffFrequencyHz({
        boreRadiusM: BORE_RADIUS_M,
        holeRadiusM: 0.005,
        wallThicknessM: WALL_M,
        halfSpacingM: 0,
      }),
    ).toThrow(RangeError);
    expect(() =>
      cutoffFrequencyHz({
        boreRadiusM: BORE_RADIUS_M,
        holeRadiusM: 0.005,
        wallThicknessM: -0.001,
        halfSpacingM: 0.02,
      }),
    ).toThrow(RangeError);
  });
});
