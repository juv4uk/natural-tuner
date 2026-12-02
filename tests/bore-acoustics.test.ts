import { describe, expect, it } from 'vitest';
import {
  effectiveLengthForPartial,
  effectiveLengthFromFundamental,
  fundamentalFromEffectiveLength,
  mouthpieceEquivalentLength,
  nearestOddPartial,
  openEndCorrection,
  speedOfSound,
} from '../src/core/bore';
import { centsBetween } from '../src/core/cents';

/**
 * Числа з паспорта інструмента, перевірені арифметикою.
 *
 * Паспорт повідомляє три «режими»: ≈177,5 Гц, ≈480 Гц, ≈705,5 Гц, при фізичній
 * довжині близько 55 см і внутрішньому діаметрі 25,2 мм. Ці тести не
 * передбачають висоту реального інструмента — вони показують, **що з цих чисел
 * випливає**, і де вони суперечать моделі закрито-відкритої труби.
 *
 * Головний висновок: поправки (обʼєм мундштука, відкритий кінець) **подовжують**
 * трубу, тобто знижують частоту. Якщо виміряна основна гармоніка вища за
 * передбачену, поправки тут ні до чого — причина інша.
 */

const BORE_DIAMETER_M = 0.0252;
const BORE_RADIUS_M = BORE_DIAMETER_M / 2;
const PHYSICAL_LENGTH_M = 0.55;
const STRAIGHT_SECTION_M = 0.44;

describe('що випливає з повідомлених режимів', () => {
  it('177,5 Гц як основна гармоніка означає ефективну довжину ≈48,3 см', () => {
    // Менше за фізичні 55 см на 6,7 см — а всі поправки мали б її ПОДОВЖИТИ.
    expect(effectiveLengthFromFundamental(177.5)).toBeCloseTo(0.483, 2);
  });

  it('фізична довжина 55 см як основна гармоніка дала б ≈156 Гц', () => {
    expect(fundamentalFromEffectiveLength(PHYSICAL_LENGTH_M)).toBeCloseTo(156.0, 1);
  });

  it('виміряні 177,5 Гц приблизно на 223 центи вищі за цю модель', () => {
    const cents = centsBetween(177.5, fundamentalFromEffectiveLength(PHYSICAL_LENGTH_M));
    expect(cents).toBeGreaterThan(215);
    expect(cents).toBeLessThan(230);
  });

  it('480 Гц як третя гармоніка означає ≈53,6 см — ближче до фізичної довжини', () => {
    // Це і є головна знахідка: середній режим узгоджується з трубою краще, ніж
    // нижній.
    const implied = effectiveLengthForPartial(480, 3);
    expect(implied).toBeCloseTo(0.536, 2);
    expect(Math.abs(implied - PHYSICAL_LENGTH_M)).toBeLessThan(0.02);
  });

  it('705,5 Гц майже точно дві октави над 177,5 Гц — 11 центів вузько', () => {
    // Точна двійна октава була б 710 Гц. 11 центів — це справжнє акустичне 4:1,
    // а не помилка показу: помилка дала б рівно 4,000.
    const cents = centsBetween(705.5, 177.5);
    expect(cents).toBeGreaterThan(2380);
    expect(cents).toBeLessThan(2400);
    expect(centsBetween(710, 705.5)).toBeCloseTo(11, 0);
  });

  it('середній режим не лягає ні на дванадцятий, ні на октаву', () => {
    expect(Math.abs(centsBetween(480, 177.5 * 3))).toBeGreaterThan(150);
    expect(Math.abs(centsBetween(480, 177.5 * 2))).toBeGreaterThan(150);
  });

  it('найближча непарна гармоніка до 480 Гц — третя, і вона далеко', () => {
    const nearest = nearestOddPartial(480, PHYSICAL_LENGTH_M);
    expect(nearest.partial).toBe(3);
    expect(Math.abs(nearest.centsOff)).toBeGreaterThan(40);
  });
});

describe('поправки, які паспорт поки не враховує', () => {
  it('відкритий кінець додає ≈7,7 мм без фланця', () => {
    expect(openEndCorrection(BORE_RADIUS_M) * 1000).toBeCloseTo(7.7, 1);
  });

  it('обʼєм мундштука 5–13 см³ додає 10–27 мм', () => {
    const small = mouthpieceEquivalentLength(5, BORE_DIAMETER_M) * 1000;
    const large = mouthpieceEquivalentLength(13.25, BORE_DIAMETER_M) * 1000;
    expect(small).toBeGreaterThan(9);
    expect(small).toBeLessThan(11);
    expect(large).toBeGreaterThan(26);
    expect(large).toBeLessThan(28);
  });

  it('поправки роблять трубу довшою, а частоту — нижчою, не навпаки', () => {
    const corrected =
      PHYSICAL_LENGTH_M +
      openEndCorrection(BORE_RADIUS_M) +
      mouthpieceEquivalentLength(8, BORE_DIAMETER_M);
    expect(corrected).toBeGreaterThan(PHYSICAL_LENGTH_M);
    expect(fundamentalFromEffectiveLength(corrected)).toBeLessThan(
      fundamentalFromEffectiveLength(PHYSICAL_LENGTH_M),
    );
  });

  it('вузол тиску на стику перехідника дав би ≈195 Гц', () => {
    // Виміряні 177,5 лежать між 156 (жорстко закритий кінець) і 195 (вузол на
    // 44 см) — це підпис часткової нещільності, а не поправки.
    expect(fundamentalFromEffectiveLength(STRAIGHT_SECTION_M)).toBeCloseTo(195.0, 1);
    expect(177.5).toBeGreaterThan(fundamentalFromEffectiveLength(PHYSICAL_LENGTH_M));
    expect(177.5).toBeLessThan(fundamentalFromEffectiveLength(STRAIGHT_SECTION_M));
  });
});

describe('обмеження моделі', () => {
  it('відмовляє на парній гармоніці, бо це вже конічний канал', () => {
    expect(() => effectiveLengthForPartial(480, 2)).toThrow(RangeError);
    expect(() => effectiveLengthForPartial(480, 0)).toThrow(RangeError);
  });

  it('відмовляє на безглуздих обʼємі й діаметрі', () => {
    expect(() => mouthpieceEquivalentLength(0, BORE_DIAMETER_M)).toThrow(RangeError);
    expect(() => mouthpieceEquivalentLength(8, 0)).toThrow(RangeError);
  });

  it('температура зсуває результат: 5 °C — це близько 15 центів', () => {
    const cents = centsBetween(speedOfSound(25), speedOfSound(20));
    expect(cents).toBeGreaterThan(12);
    expect(cents).toBeLessThan(18);
  });
});
