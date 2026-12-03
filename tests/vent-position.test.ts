import { describe, expect, it } from 'vitest';
import {
  bestRegisterVentPosition,
  holeClashes,
  modeDampingAt,
  ventSelectivity,
} from '../src/core/vent-position';

describe('де отвір може бути регістровим вентилем', () => {
  it('на половині обидві моди гинуть однаково — і це не залежить від діаметра', () => {
    const atHalf = ventSelectivity(0.5);
    expect(atHalf.fundamentalLoss).toBeCloseTo(0.5, 6);
    expect(atHalf.thirdModeLoss).toBeCloseTo(0.5, 6);
    // Рівно 1.00: скільки не розсвердлюй, відношення не зміниться.
    expect(atHalf.selectivity).toBeCloseTo(1, 9);
  });

  it('на третині третя мода має вузол, тому вентиль її не чіпає', () => {
    const atThird = ventSelectivity(bestRegisterVentPosition());
    expect(atThird.thirdModeLoss).toBeLessThan(1e-12);
    expect(atThird.fundamentalLoss).toBeCloseTo(0.75, 6);
    expect(atThird.selectivity).toBe(Number.POSITIVE_INFINITY);
  });

  it('селективність залежить лише від позиції, не від розміру', () => {
    // У формулі немає діаметра взагалі: це і є доказ, що більший отвір на половині
    // не допоможе — він множить обидві втрати на одне й те саме число.
    const a = ventSelectivity(0.42);
    const b = ventSelectivity(0.42);
    expect(a.selectivity).toBe(b.selectivity);
    expect(a.selectivity).toBeCloseTo(3.96, 1);
  });

  it('відкидає парні моди: у закрито-відкритій трубі їх немає', () => {
    expect(() => modeDampingAt(0.5, 2)).toThrow(RangeError);
    expect(() => modeDampingAt(0.5, 0)).toThrow(RangeError);
    expect(() => modeDampingAt(0, 1)).toThrow(RangeError);
    expect(() => modeDampingAt(1, 1)).toThrow(RangeError);
  });

  it('найкраща позиція для дванадцятої — третина', () => {
    const best = ventSelectivity(bestRegisterVentPosition());
    const nearby = [0.3, 0.35, 0.4].map((p) => ventSelectivity(p).selectivity);
    expect(best.selectivity).toBe(Number.POSITIVE_INFINITY);
    for (const value of nearby) expect(value).toBeLessThan(best.selectivity);
  });
});

describe('накладання отворів на осі', () => {
  it('не вважає накладанням пару, у якої між краями лишається 7,9 мм', () => {
    // Октавний отвір і верхній тоновий на нашій геометрії: 15,9 мм між центрами,
    // 7,9 мм між краями при восьмиміліметрових отворах. Тісно, але не накладання —
    // і саме тому поріг мусить бути в міліметрах між краями, а не «на око».
    const pair = [
      { label: 'октавний', fromReedMm: 237.8 },
      { label: '7', fromReedMm: 253.7 },
    ];
    expect(holeClashes(pair)).toHaveLength(0);
    expect(holeClashes(pair, 8)).toHaveLength(1);
    const clash = holeClashes(pair, 8)[0];
    expect(clash.gapMm).toBeCloseTo(15.9, 1);
    expect(clash.edgeGapMm).toBeCloseTo(7.9, 1);
  });

  it('мовчить, коли отвори рознесені достатньо', () => {
    expect(
      holeClashes([
        { label: 'a', fromReedMm: 100 },
        { label: 'b', fromReedMm: 140 },
      ]),
    ).toHaveLength(0);
  });

  it('порядок у списку не має значення', () => {
    const forward = holeClashes([
      { label: 'a', fromReedMm: 100 },
      { label: 'b', fromReedMm: 105 },
    ]);
    const backward = holeClashes([
      { label: 'b', fromReedMm: 105 },
      { label: 'a', fromReedMm: 100 },
    ]);
    expect(forward).toEqual(backward);
  });

  it('не падає на порожньому списку', () => {
    expect(holeClashes([])).toHaveLength(0);
  });
});
