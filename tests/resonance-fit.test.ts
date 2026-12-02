import { describe, expect, it } from 'vitest';
import {
  compareHypotheses,
  fitOddSeries,
  hasEnoughEvidence,
  rankSeriesFits,
  type SpectrumPeak,
} from '../src/core/resonance-fit';

/**
 * Питання з дослідження акустики: чи 177,5 / 480 / 705,5 Гц — це часткові тони
 * одного звуку, чи три окремі режими? Відповідь дає **один** запис сталого тону,
 * а не три окремі показники тюнера.
 *
 * Тести перевіряють саме це: чи лягають піки на непарну серію, чи не зараховує
 * функція збіг двічі, і чи вміє вона сказати «замало доказів».
 */

const peak = (frequencyHz: number, levelDb = 0): SpectrumPeak => ({ frequencyHz, levelDb });

/** Непарна серія для основної ноти. */
const oddSeries = (fundamentalHz: number, partials: number[]): SpectrumPeak[] =>
  partials.map((partial) => peak(fundamentalHz * partial));

describe('накладання на непарну серію', () => {
  it('чиста серія 1:3:5 укладається повністю', () => {
    const fit = fitOddSeries(oddSeries(177.5, [1, 3, 5]), 177.5);
    expect(fit.matched).toBe(3);
    expect(fit.meanAbsCents).toBeCloseTo(0, 6);
    expect(fit.matches.map((match) => match.partial)).toEqual([1, 3, 5]);
  });

  it('480 Гц не лягає на третю гармоніку 177,5 Гц', () => {
    // 3 × 177,5 = 532,5. Різниця — 180 центів, тобто не «майже».
    const fit = fitOddSeries([peak(177.5), peak(480)], 177.5);
    expect(fit.matched).toBe(1);
    expect(fit.matches[0]!.partial).toBe(1);
  });

  it('той самий набір лягає на серію 160 Гц: 480 — її третя гармоніка', () => {
    const fit = fitOddSeries([peak(160), peak(480)], 160);
    expect(fit.matched).toBe(2);
    expect(fit.matches.map((match) => match.partial)).toEqual([1, 3]);
  });

  it('пік на парній гармоніці не зараховується', () => {
    // 2f = 355 Гц: конічний корпус дав би збіг, циліндричний — ні.
    const fit = fitOddSeries([peak(177.5), peak(355)], 177.5);
    expect(fit.matched).toBe(1);
  });

  it('не зараховує один пік двічі на різні гармоніки', () => {
    const fit = fitOddSeries([peak(177.5 * 3)], 177.5);
    expect(fit.matched).toBe(1);
  });

  it('з двох піків на ту саму гармоніку береться ближчий', () => {
    const fit = fitOddSeries([peak(532.5 * 1.02), peak(532.5 * 1.001)], 177.5);
    expect(fit.matched).toBe(1);
    expect(Math.abs(fit.matches[0]!.cents)).toBeLessThan(2);
  });

  it('допуск можна звузити, і тоді нечіткий збіг відпадає', () => {
    const loose = fitOddSeries([peak(177.5 * 1.03)], 177.5, { toleranceCents: 60 });
    const tight = fitOddSeries([peak(177.5 * 1.03)], 177.5, { toleranceCents: 10 });
    expect(loose.matched).toBe(1);
    expect(tight.matched).toBe(0);
  });

  it('рахує найгірше відхилення, а не лише середнє', () => {
    const fit = fitOddSeries([peak(177.5), peak(532.5 * 1.01)], 177.5);
    expect(fit.worstCents).toBeGreaterThan(fit.meanAbsCents);
  });

  it('порожній набір дає нуль збігів і безкінечну похибку', () => {
    const fit = fitOddSeries([], 177.5);
    expect(fit.matched).toBe(0);
    expect(fit.meanAbsCents).toBe(Number.POSITIVE_INFINITY);
  });

  it('ігнорує безглузді піки, а не падає', () => {
    const fit = fitOddSeries([peak(177.5), peak(0), peak(Number.NaN)], 177.5);
    expect(fit.total).toBe(1);
    expect(fit.matched).toBe(1);
  });

  it('відмовляє на безглуздій основній ноті й допуску', () => {
    expect(() => fitOddSeries([peak(177.5)], 0)).toThrow(RangeError);
    expect(() => fitOddSeries([peak(177.5)], 177.5, { toleranceCents: 0 })).toThrow(RangeError);
    expect(() => fitOddSeries([peak(177.5)], 177.5, { maxPartial: 0 })).toThrow(RangeError);
  });
});

describe('порівняння гіпотез паспорта', () => {
  const hypotheses = [
    { label: '177,5 — основна', fundamentalHz: 177.5 },
    { label: '480 — третя від 160', fundamentalHz: 160 },
  ];

  it('обидві гіпотези повертаються з числами, а не з вердиктом', () => {
    const comparison = compareHypotheses([peak(177.5), peak(480), peak(532.5)], hypotheses);
    expect(comparison).toHaveLength(2);
    // Гіпотеза 177,5 збирає два піки (сама нота й 532,5), гіпотеза 160 — лише
    // 480. Саме тому число збігів, а не «відповідь», і показується.
    expect(comparison[0]!.fit.matched).toBe(2);
    expect(comparison[1]!.fit.matched).toBe(1);
  });

  it('набір із чистою серією 177,5 схиляє вибір до неї', () => {
    const comparison = compareHypotheses(oddSeries(177.5, [1, 3, 5]), hypotheses);
    expect(comparison[0]!.fit.matched).toBe(3);
    expect(comparison[1]!.fit.matched).toBeLessThan(3);
  });
});

describe('коли доказів замало', () => {
  it('два збіги — ще не доказ', () => {
    const fit = fitOddSeries([peak(177.5), peak(532.5)], 177.5);
    expect(fit.matched).toBe(2);
    expect(hasEnoughEvidence(fit)).toBe(false);
  });

  it('три точні збіги — доказ', () => {
    expect(hasEnoughEvidence(fitOddSeries(oddSeries(177.5, [1, 3, 5]), 177.5))).toBe(true);
  });

  it('три збіги, але грубі — знову замало', () => {
    // 35 ¢ укладається в допуск 45 ¢, але це вже «десь близько», а не «на гармоніці».
    const rough = [1, 3, 5].map((partial) => peak(177.5 * partial * Math.pow(2, 35 / 1200)));
    const fit = fitOddSeries(rough, 177.5);
    expect(fit.matched).toBe(3);
    expect(hasEnoughEvidence(fit)).toBe(false);
  });

  it('похибка в межах вимірювальної точності доказ не скасовує', () => {
    // 15 ¢ — рівень похибки для довгого сталого тону за джерелами.
    const fine = [1, 3, 5].map((partial) => peak(177.5 * partial * Math.pow(2, 15 / 1200)));
    expect(hasEnoughEvidence(fitOddSeries(fine, 177.5))).toBe(true);
  });
});

describe('перебір кандидатів серед піків', () => {
  it('знаходить основну ноту, якщо серія справжня', () => {
    const fits = rankSeriesFits(oddSeries(160, [1, 3, 5]));
    expect(fits[0]!.fundamentalHz).toBeCloseTo(160, 6);
    expect(fits[0]!.matched).toBe(3);
  });

  it('не вигадує серію з одного піка', () => {
    const fits = rankSeriesFits([peak(480)]);
    expect(fits[0]!.matched).toBe(1);
    expect(hasEnoughEvidence(fits[0]!)).toBe(false);
  });

  it('відновлює кандидата F₀ за піками 3f, 5f і 7f без видимого фундаментального піка', () => {
    const peaks = oddSeries(177.5, [3, 5, 7]);
    const fits = rankSeriesFits(peaks);

    expect(fits[0]!.fundamentalHz).toBeCloseTo(177.5, 6);
    expect(fits[0]!.matched).toBe(3);
    expect(fits[0]!.matches.map((match) => match.partial)).toEqual([3, 5, 7]);
    expect(fits[0]!.fundamentalObserved).toBe(false);
    expect(hasEnoughEvidence(fits[0]!)).toBe(true);
  });

  it('ранжує простіше пояснення вище субгармоніки, коли видно лише 3f і 5f', () => {
    const fits = rankSeriesFits(oddSeries(177.5, [3, 5]));
    const best = fits[0]!;

    expect(best.fundamentalHz).toBeCloseTo(177.5, 6);
    expect(best.matches.map((match) => match.partial)).toEqual([3, 5]);
    expect(best.fundamentalObserved).toBe(false);
    // Дві точки не доводять F₀: це лише стабільніший порядок показу гіпотез.
    expect(hasEnoughEvidence(best)).toBe(false);
  });

  it('позначає фундамент як спостережений, коли пік f присутній', () => {
    const fits = rankSeriesFits(oddSeries(177.5, [1, 3, 5]));
    expect(fits[0]!.fundamentalHz).toBeCloseTo(177.5, 6);
    expect(fits[0]!.fundamentalObserved).toBe(true);
  });

  it('об’єднує близькі оцінки однієї основної частоти в cents-просторі', () => {
    const peaks = [
      peak(177.5 * 3),
      peak(177.5 * 5 * Math.pow(2, 1 / 1_200)),
      peak(177.5 * 7 * Math.pow(2, -1 / 1_200)),
    ];
    const fits = rankSeriesFits(peaks);
    const nearFundamental = fits.filter(
      (fit) => Math.abs(1_200 * Math.log2(fit.fundamentalHz / 177.5)) < 5,
    );
    expect(nearFundamental).toHaveLength(1);
    expect(nearFundamental[0]!.fundamentalObserved).toBe(false);
  });

  it('перевіряє діапазон і кількість кандидатів', () => {
    expect(() => rankSeriesFits([peak(480)], { minFundamentalHz: 0 })).toThrow(RangeError);
    expect(() => rankSeriesFits([peak(480)], { maxFundamentalHz: 0 })).toThrow(RangeError);
    expect(() => rankSeriesFits([peak(480)], { maxCandidates: 0 })).toThrow(RangeError);
    expect(() => rankSeriesFits([peak(480)], { candidateMergeToleranceCents: -1 })).toThrow(RangeError);
  });

  it('порожній спектр дає порожній список', () => {
    expect(rankSeriesFits([])).toEqual([]);
  });

  it('ставить на перше місце більше збігів, а не нижчу частоту', () => {
    // 160 дає три збіги, 177,5 — лише один. Порядок визначає покриття.
    const peaks = [...oddSeries(160, [1, 3, 5]), peak(177.5)];
    const fits = rankSeriesFits(peaks);
    expect(fits[0]!.fundamentalHz).toBeCloseTo(160, 6);
  });
});
