import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { secondRegisterFrequency, toneHoleFrequency, tubeFundamentalFrequency } from '../src/core/register-vent';

/**
 * Бансакс — циліндричний канал із тростиною, тобто шалюмо, а не саксофон.
 * Наслідок: передування йде на дуодециму (×3), не на октаву (×2). Цей тест
 * тримає саме ту властивість, на якій стоять усі рішення про отвори.
 */
describe('циліндричний канал передувається на дуодециму', () => {
  it('друга мода — це трикратна частота, а не двократна', () => {
    const fundamental = 177.5;
    const second = secondRegisterFrequency(fundamental);
    expect(second).toBeCloseTo(fundamental * 3, 9);
    // Саме те, що відрізняє шалюмо від саксофона: ×2 дало б октаву.
    expect(second).not.toBeCloseTo(fundamental * 2, 1);
  });

  it('відношення стале для будь-якої опори', () => {
    for (const fundamental of [110, 155.9, 177.5, 261.63, 440]) {
      expect(secondRegisterFrequency(fundamental) / fundamental).toBeCloseTo(3, 12);
    }
  });

  it('дуодецима — це 1902 центи, а не 1200', () => {
    const cents = 1200 * Math.log2(3);
    expect(cents).toBeCloseTo(1901.955, 3);
    expect(cents - 1200).toBeCloseTo(701.955, 3); // октава плюс квінта
  });

  it('отвір на третині дає рівно дуодециму, отвір на половині — октаву', () => {
    const lengthMm = 483;
    const fundamental = tubeFundamentalFrequency(lengthMm);
    const atThird = toneHoleFrequency(lengthMm, lengthMm / 3);
    const atHalf = toneHoleFrequency(lengthMm, lengthMm / 2);
    expect(atThird / fundamental).toBeCloseTo(3, 2);
    expect(atHalf / fundamental).toBeCloseTo(2, 2);
  });
});

describe('документ і код кажуть те саме', () => {
  it('docs/CHALUMEAU.md існує й називає дуодециму, а не октаву', () => {
    const text = readFileSync('docs/CHALUMEAU.md', 'utf8');
    expect(text).toContain('дуодециму');
    expect(text).toContain('циліндричний');
    // Ключове твердження: бансакс — шалюмо, не саксофон.
    expect(text).toContain('Бансакс — не саксофон');
  });

  it('документ не обіцяє октавного отвору, якого фізика не дає', () => {
    const text = readFileSync('docs/CHALUMEAU.md', 'utf8');
    expect(text).toContain('Отвір, який «перемикає на октаву», шукав би моду, якої в циліндрі немає');
  });
});
