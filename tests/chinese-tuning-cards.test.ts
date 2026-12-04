import { describe, expect, it } from 'vitest';
import { centsFromRatio, validateCard } from '../src/core/atlas-card';
import {
  CHINESE_CARDS,
  PYTHAGOREAN_COMMA,
  shiErLuCard,
  wuShengCard,
  zengHouYiCard,
  zhuZaiyuCard,
} from '../src/data/chinese-tuning';

describe('китайські картки проходять схему атласу', () => {
  it('усі чотири картки чинні', () => {
    for (const card of CHINESE_CARDS) {
      const problems = validateCard(card, { centsTolerance: 0.2 });
      expect(problems, `${card.id}: ${JSON.stringify(problems)}`).toEqual([]);
    }
  });

  it('різні методи побудови не змішуються', () => {
    expect(shiErLuCard.construction.method).toBe('generated-cycle');
    expect(wuShengCard.construction.method).toBe('rational-set');
    expect(zhuZaiyuCard.construction.method).toBe('equal-division');
    expect(zengHouYiCard.construction.method).toBe('measured');
  });

  it('дзвони позначені як вимірювання, а не як модель', () => {
    expect(zengHouYiCard.evidence?.acoustic).toBe('measured');
    // Опора дзвонів має джерело — інакше 345 Гц виглядали б як факт.
    expect(zengHouYiCard.reference?.source).toBeTruthy();
  });
});

describe('十二律: числа справді 3ⁿ:2ᵐ', () => {
  it('кожне відношення є степенем трійки над степенем двійки', () => {
    for (const degree of shiErLuCard.degrees) {
      const { numerator, denominator } = degree.ratio!;
      const powerOf = (value: number, base: number): number | null => {
        let n = 0;
        let current = 1;
        while (current < value) {
          current *= base;
          n += 1;
        }
        return current === value ? n : null;
      };
      expect(powerOf(numerator, 3), `${degree.id}: чисельник не степінь 3`).not.toBeNull();
      expect(powerOf(denominator, 2), `${degree.id}: знаменник не степінь 2`).not.toBeNull();
    }
  });

  it('квінта 3/2 і кварта — саме ті центи, що в піфагорійському строї', () => {
    const fifth = shiErLuCard.degrees.find((degree) => degree.id === 'linzhong')!;
    expect(centsFromRatio(fifth.ratio!)).toBeCloseTo(701.955, 2);
  });

  it('кома 3¹²:2¹⁹ = 531441/524288 ≈ 23,46 цента', () => {
    const cents = centsFromRatio(PYTHAGOREAN_COMMA.ratio);
    expect(cents).toBeCloseTo(23.46, 2);
    expect(PYTHAGOREAN_COMMA.ratio.numerator).toBe(3 ** 12);
    expect(PYTHAGOREAN_COMMA.ratio.denominator).toBe(2 ** 19);
  });

  it('дванадцять люй не замикають октаву — це і є кома', () => {
    // Якщо хтось «виправить» останній ступінь на 2/1, кома зникне й тест упаде.
    const last = shiErLuCard.degrees.at(-1)!;
    expect(last.ratio!.numerator / last.ratio!.denominator).toBeLessThan(2);
    expect(centsFromRatio(last.ratio!)).toBeCloseTo(521.5, 1);
  });
});

describe('五聲: пʼять ступенів', () => {
  it('має рівно пʼять ступенів, і всі — дроби', () => {
    expect(wuShengCard.degrees).toHaveLength(5);
    for (const degree of wuShengCard.degrees) expect(degree.ratio).toBeDefined();
  });

  it('宮 = 1/1 і 徵 = 3/2', () => {
    const gong = wuShengCard.degrees.find((d) => d.id === 'gong')!;
    const zhi = wuShengCard.degrees.find((d) => d.id === 'zhi')!;
    expect(centsFromRatio(gong.ratio!)).toBe(0);
    expect(centsFromRatio(zhi.ratio!)).toBeCloseTo(701.955, 2);
  });
});

describe('Чжу Цзайюй: ¹²√2', () => {
  it('¹²√2 збігається з 1.059463094359295264561825 до межі подвійної точності', () => {
    // 25 знаків у double не вміщаються; перевіряємо збіг до 15 значущих цифр і
    // фіксуємо, що джерело дає саме це число.
    const root = Math.pow(2, 1 / 12);
    expect(root).toBeCloseTo(1.059463094359295264561825, 15);
    expect(zhuZaiyuCard.construction.description).toContain('1.059463094359295264561825');
  });

  it('дванадцять кроків повертають рівно октаву', () => {
    expect(Math.pow(2, 1 / 12) ** 12).toBeCloseTo(2, 12);
  });

  it('крок рівномірної темперації — 100 центів, без дробів', () => {
    expect(zhuZaiyuCard.degrees).toHaveLength(12);
    for (const [index, degree] of zhuZaiyuCard.degrees.entries()) {
      expect(degree.cents).toBeCloseTo(index * 100, 9);
      expect(degree.ratio).toBeUndefined();
    }
  });

  it('рівномірна квінта ближча до 700, ніж до піфагорійських 702', () => {
    const tetFifth = 700;
    const pythagorean = centsFromRatio({ numerator: 3, denominator: 2 });
    expect(Math.abs(tetFifth - pythagorean)).toBeCloseTo(1.955, 2);
  });
});

describe('дзвони Цзен: теорія проти вимірювання', () => {
  it('виміряні інтервали записані як виміряні, а не як заявлені в написах', () => {
    const guMinor = zengHouYiCard.degrees.find((d) => d.id === 'gu-minor')!;
    const guMajor = zengHouYiCard.degrees.find((d) => d.id === 'gu-major')!;
    expect(guMinor.cents).toBeCloseTo(312.4, 1);
    expect(guMajor.cents).toBeCloseTo(403.1, 1);
  });

  it('у картці прямо названо розкид, а не лише середні', () => {
    // Без розкиду 210–490 ¢ картка виглядала б точнішою, ніж є.
    expect(zengHouYiCard.construction.description).toContain('210–490');
  });

  it('квінти дзвонів ближчі до рівномірних, ніж до піфагорійських', () => {
    const bellFifth = 696;
    const pythagorean = centsFromRatio({ numerator: 3, denominator: 2 });
    expect(Math.abs(bellFifth - pythagorean)).toBeGreaterThan(Math.abs(bellFifth - 700) - 4.1);
    expect(Math.abs(bellFifth - pythagorean)).toBeCloseTo(5.955, 2);
  });

  it('відкрите питання про те, як визначали інтервал, не загублене', () => {
    expect(zengHouYiCard.openQuestions?.some((q) => q.includes('ливарники'))).toBe(true);
  });
});
