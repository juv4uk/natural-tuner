import { describe, expect, it } from 'vitest';
import {
  CYLINDRICAL_REGISTER_CENTS,
  glideStaysInOneRegister,
  registerBreakHz,
  registerCrossing,
  registerOf,
} from '../src/core/register-break';

/**
 * Злам регістра на циліндричному корпусі — це дванадцятий, а не октава.
 *
 * Це не деталь: через злам на дванадцятий безперервне ковзання неможливе, і
 * саме тому бансурі (відкрита з обох кінців, перевищує октаву) підходить для
 * meend, а наш корпус — ні. Тести фіксують саме це, а не «правильне число».
 */

const FUNDAMENTAL = 177.5;

describe('де лежить злам', () => {
  it('для циліндричного корпуса — на третій гармоніці', () => {
    expect(registerBreakHz(FUNDAMENTAL)).toBeCloseTo(532.5, 6);
  });

  it('це 1902 центи, тобто дванадцятий, а не октава', () => {
    expect(CYLINDRICAL_REGISTER_CENTS).toBeCloseTo(1902, 0);
    expect(CYLINDRICAL_REGISTER_CENTS).toBeGreaterThan(1200 + 600);
  });

  it('для конічного корпуса той самий виклик дає октаву', () => {
    // Гобой і саксофон перевищують октаву — саме тому там ковзання простіше.
    expect(registerBreakHz(FUNDAMENTAL, 2)).toBeCloseTo(355, 6);
  });

  it('відмовляє на безглуздих входах', () => {
    expect(() => registerBreakHz(0)).toThrow(RangeError);
    expect(() => registerBreakHz(-1)).toThrow(RangeError);
    expect(() => registerBreakHz(FUNDAMENTAL, 1)).toThrow(RangeError);
  });
});

describe('регістр для частоти', () => {
  it('нижче зламу — перший регістр, на зламі й вище — другий', () => {
    expect(registerOf(400, FUNDAMENTAL)).toBe('first');
    expect(registerOf(532.5, FUNDAMENTAL)).toBe('second');
    expect(registerOf(705.5, FUNDAMENTAL)).toBe('second');
  });

  it('верхній режим нашого інструмента лежить у другому регістрі', () => {
    // 705,5 Гц вище за 532,5 — тобто це вже інший регістр, а не «та сама нота
    // вище». Саме тут і живе злам.
    expect(registerOf(705.5, FUNDAMENTAL)).toBe('second');
  });
});

describe('чи перетинає траєкторія злам', () => {
  it('ковзання всередині регістра не перетинає', () => {
    const points = [
      { timeMs: 0, frequencyHz: 300 },
      { timeMs: 100, frequencyHz: 400 },
      { timeMs: 200, frequencyHz: 500 },
    ];
    const crossing = registerCrossing(points, FUNDAMENTAL);
    expect(crossing.crosses).toBe(false);
    expect(crossing.pointsBelow).toBe(3);
    expect(crossing.pointsAbove).toBe(0);
  });

  it('ковзання через злам перетинає — і це головне попередження', () => {
    const points = [
      { timeMs: 0, frequencyHz: 450 },
      { timeMs: 100, frequencyHz: 532.5 },
      { timeMs: 200, frequencyHz: 600 },
    ];
    const crossing = registerCrossing(points, FUNDAMENTAL);
    expect(crossing.crosses).toBe(true);
    expect(crossing.pointsAbove).toBe(2);
    expect(crossing.pointsBelow).toBe(1);
  });

  it('каже, наскільки близько траєкторія підійшла до зламу', () => {
    const points = [
      { timeMs: 0, frequencyHz: 500 },
      { timeMs: 100, frequencyHz: 532.5 },
    ];
    expect(registerCrossing(points, FUNDAMENTAL).closestCents).toBeCloseTo(0, 6);
  });

  it('порожня траєкторія не перетинає нічого', () => {
    const crossing = registerCrossing([], FUNDAMENTAL);
    expect(crossing.crosses).toBe(false);
    expect(crossing.closestCents).toBe(Number.POSITIVE_INFINITY);
  });

  it('ігнорує безглузді точки, а не падає', () => {
    const points = [
      { timeMs: 0, frequencyHz: 400 },
      { timeMs: 10, frequencyHz: 0 },
      { timeMs: 20, frequencyHz: Number.NaN },
    ];
    const crossing = registerCrossing(points, FUNDAMENTAL);
    expect(crossing.pointsBelow).toBe(1);
    expect(crossing.crosses).toBe(false);
  });
});

describe('чи можливе безперервне ковзання', () => {
  it('між нотами одного регістра — так', () => {
    expect(glideStaysInOneRegister(200, 500, FUNDAMENTAL)).toBe(true);
  });

  it('через злам — ні', () => {
    expect(glideStaysInOneRegister(450, 600, FUNDAMENTAL)).toBe(false);
  });

  it('порядок нот не має значення', () => {
    expect(glideStaysInOneRegister(600, 450, FUNDAMENTAL)).toBe(false);
    expect(glideStaysInOneRegister(500, 200, FUNDAMENTAL)).toBe(true);
  });
});
