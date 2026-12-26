/**
 * Межі чисел, ділення на нуль і NaN у `src/core`: проби до аудиту З24 (26.12.2026).
 * Кожна проба падала на коді до виправлення; поведінка — та, що обіцяють
 * док-коментарі модулів і сусідні guard'и.
 */
import { describe, expect, it } from 'vitest';
import { centsBetween, formatCents } from '../src/core/cents';
import { cutoffFrequencyHz, effectiveLengthForPartial, nearestOddPartial } from '../src/core/bore';
import { ventReadiness } from '../src/core/register-vent';
import { inharmonicityForStretch, stiffStringPartials } from '../src/core/octave-stretch';
import { glideStaysInOneRegister, registerOf } from '../src/core/register-break';
import { midiToLabel } from '../src/core/notes';
import { describePhases } from '../src/core/phase-table';
import { formatSwaraReadout } from '../src/core/swara';
import { findTableDrift } from '../src/core/table-import';
import { summariseTrend } from '../src/core/practice-trend';

describe('межі чисел', () => {
  it('formatCents не друкує Infinity на скінченному вході', () => {
    expect(formatCents(Number.MAX_VALUE)).toBe('—');
    expect(formatCents(1e308)).toBe('—');
  });

  it('formatCents тримає форму «одна десята, кома» і за 1e21', () => {
    expect(formatCents(1e21)).toMatch(/^[+-]?\d+,\d ¢$/);
    expect(formatCents(-1e21)).toMatch(/^-\d+,\d ¢$/);
    expect(formatCents(1e20)).toBe('+100000000000000000000,0 ¢');
  });

  it('centsBetween не переповнює проміжне відношення', () => {
    expect(centsBetween(1, Number.MIN_VALUE)).toBeCloseTo(1288800, 3);
    expect(Number.isFinite(centsBetween(1e308, 1e-308))).toBe(true);
    expect(Number.isFinite(centsBetween(1e-308, 1e308))).toBe(true);
  });
});

describe('ділення на нуль і NaN', () => {
  it('effectiveLengthForPartial відхиляє нульову, відʼємну й NaN частоту та нульову швидкість', () => {
    expect(() => effectiveLengthForPartial(0, 1)).toThrow(RangeError);
    expect(() => effectiveLengthForPartial(-100, 1)).toThrow(RangeError);
    expect(() => effectiveLengthForPartial(Number.NaN, 1)).toThrow(RangeError);
    expect(() => effectiveLengthForPartial(480, 1, 0)).toThrow(RangeError);
  });

  it('nearestOddPartial відхиляє NaN і нульову частоту', () => {
    expect(() => nearestOddPartial(Number.NaN, 0.5)).toThrow(RangeError);
    expect(() => nearestOddPartial(0, 0.5)).toThrow(RangeError);
  });

  it('nearestOddPartial знаходить 11-ту гармоніку, а не спиняється на 9-й', () => {
    const speed = 343.21;
    const length = speed / (4 * 100);
    const out = nearestOddPartial(1100, length, speed);
    expect(out.partial).toBe(11);
    expect(out.centsOff).toBeCloseTo(0, 6);
  });

  it('cutoffFrequencyHz відхиляє NaN-товщину й нульову швидкість', () => {
    expect(() => cutoffFrequencyHz({
      boreRadiusM: 0.0126, holeRadiusM: 0.005, wallThicknessM: Number.NaN, halfSpacingM: 0.02,
    })).toThrow(RangeError);
    expect(() => cutoffFrequencyHz({
      boreRadiusM: 0.0126, holeRadiusM: 0.005, wallThicknessM: 0.0034, halfSpacingM: 0.02,
      speedOfSoundMps: 0,
    })).toThrow(RangeError);
  });

  it('ventReadiness відхиляє температуру нижче абсолютного нуля, а не друкує «NaN мм»', () => {
    expect(() => ventReadiness({
      physicalLengthMm: 550, boreRadiusMm: 12.5, measuredFundamentalHz: 177.5, temperatureC: -300,
    })).toThrow(RangeError);
    expect(() => ventReadiness({
      physicalLengthMm: 550, boreRadiusMm: 12.5, measuredFundamentalHz: 177.5, temperatureC: Number.NaN,
    })).toThrow(RangeError);
  });

  it('inharmonicityForStretch відхиляє відʼємний розтяг і NaN', () => {
    expect(() => inharmonicityForStretch(-10)).toThrow(RangeError);
    expect(() => inharmonicityForStretch(Number.NaN)).toThrow(RangeError);
  });

  it('stiffStringPartials відхиляє NaN і Infinity', () => {
    expect(() => stiffStringPartials(Number.NaN, 3)).toThrow(RangeError);
    expect(() => stiffStringPartials(Number.POSITIVE_INFINITY, 3)).toThrow(RangeError);
  });

  it('registerOf і glideStaysInOneRegister не вигадують відповідь на NaN', () => {
    expect(() => registerOf(Number.NaN, 100)).toThrow(RangeError);
    expect(glideStaysInOneRegister(Number.NaN, 100, 100)).toBe(false);
    expect(glideStaysInOneRegister(Number.NaN, Number.NaN, 100)).toBe(false);
  });

  it('midiToLabel відхиляє NaN, а не друкує «undefinedNaN»', () => {
    expect(() => midiToLabel(Number.NaN)).toThrow(RangeError);
    expect(() => midiToLabel(Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });

  it('findTableDrift з NaN-допуском не мовчить', () => {
    const rows = [
      { label: 'a', ratio: { numerator: 1, denominator: 1 }, frequenciesHz: [220] },
      { label: 'b', ratio: { numerator: 3, denominator: 2 }, frequenciesHz: [331] },
    ];
    expect(() => findTableDrift(rows, Number.NaN)).toThrow(RangeError);
    expect(() => findTableDrift(rows, -1)).toThrow(RangeError);
  });

  it('summariseTrend з NaN-порогом шуму не дає вердикту «дрейфує»', () => {
    const rec = (cents: number, minute: number) => ({
      capturedAt: new Date(Date.UTC(2026, 11, 1, 10, minute)).toISOString(),
      centsDeviation: cents,
      instrument: 'bansax',
    });
    const records = [rec(1, 0), rec(2, 1), rec(3, 2), rec(4, 3)] as never;
    expect(() => summariseTrend(records, { minimumPerHalf: 2, noiseCents: Number.NaN })).toThrow(RangeError);
  });
});

describe('округлення й межі відображення', () => {
  it('describePhases вибирає одиницю після округлення і не друкує NaN', () => {
    expect(describePhases([{ kind: 'hold', durationMs: 999.5 } as never])[0]!.duration).toBe('1.00 с');
    expect(describePhases([{ kind: 'hold', durationMs: 999.4 } as never])[0]!.duration).toBe('999 мс');
    expect(describePhases([{ kind: 'hold', durationMs: Number.NaN } as never])[0]!.duration).toBe('—');
  });

  it('formatSwaraReadout не показує «−0 ¢»', () => {
    const out = formatSwaraReadout({
      swara: 'S', register: 'madhya', centsOff: -0.4, targetHz: 220, octaveFromSa: 0,
    });
    expect(out).not.toContain('−0 ¢');
    expect(out).toContain('±0 ¢');
  });
});
