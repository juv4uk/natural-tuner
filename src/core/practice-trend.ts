import { formatCents } from './cents';
import type { MeasurementRecord } from './measurement';

/**
 * Чи сповзає стрій протягом сесії.
 *
 * Підсумок за ступенями каже, **де** ви промахуєтесь. Він не каже, **коли**:
 * перші п'ять хвилин можуть бути чисті, а далі все їде вгору. Для духового
 * інструмента це не дрібниця — тепла труба звучить вище, і дослідження акустики
 * нашого корпуса дає порядок величини: близько 30 центів на 10 °C.
 *
 * Тому тут порівнюються дві половини сесії, а не весь масив одразу.
 *
 * ## Чому половини, а не регресія
 *
 * Половини дають одне число, яке можна сказати вголос: «друга половина вища на
 * 12 центів». Лінійна регресія дала б нахил у центах за хвилину, точніший, але
 * незрозуміліший, і він приховував би стрибок, який трапляється між ними.
 */

export interface PracticeTrendOptions {
  /** Restrict to one instrument: mixing two says nothing about either. */
  instrument?: string;
  /** Below this many records per half the trend is not reported. Default 5. */
  minimumPerHalf?: number;
  /**
   * Drift below this many cents is treated as noise rather than a trend.
   * Default 5: roughly the limit of what a player can hear and correct.
   */
  noiseCents?: number;
}

export interface PracticeTrend {
  /** Records that took part, after filtering. */
  sampleCount: number;
  firstHalfMeanCents: number;
  secondHalfMeanCents: number;
  /** Second half minus first half, in cents. Positive means the later half was sharper. */
  driftCents: number;
  /** How long the measured span lasted, in minutes. */
  spanMinutes: number;
  /**
   * `drifting-sharp`, `drifting-flat`, `stable` or `not-enough-data`.
   */
  verdict: 'drifting-sharp' | 'drifting-flat' | 'stable' | 'not-enough-data';
  /** One sentence a player can act on. */
  sentence: string;
}

function mean(values: readonly number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function summariseTrend(
  records: readonly MeasurementRecord[],
  options: PracticeTrendOptions = {},
): PracticeTrend {
  const minimumPerHalf = options.minimumPerHalf ?? 5;
  const noiseCents = options.noiseCents ?? 5;
  if (!Number.isFinite(noiseCents) || noiseCents < 0) {
    throw new RangeError('Поріг шуму мусить бути скінченним і невід’ємним.');
  }

  const filtered = records
    .filter((record) => (options.instrument ? record.instrument === options.instrument : true))
    .filter((record) => Number.isFinite(record.centsDeviation))
    .slice()
    .sort((a, b) => Date.parse(a.capturedAt) - Date.parse(b.capturedAt));

  const empty: PracticeTrend = {
    sampleCount: filtered.length,
    firstHalfMeanCents: 0,
    secondHalfMeanCents: 0,
    driftCents: 0,
    spanMinutes: 0,
    verdict: 'not-enough-data',
    sentence: `Замало записів для тренду: потрібно щонайменше ${minimumPerHalf * 2}.`,
  };

  if (filtered.length < minimumPerHalf * 2) return empty;

  const middle = Math.floor(filtered.length / 2);
  const firstHalf = filtered.slice(0, middle);
  const secondHalf = filtered.slice(middle);
  if (firstHalf.length < minimumPerHalf || secondHalf.length < minimumPerHalf) return empty;

  const firstHalfMeanCents = mean(firstHalf.map((record) => record.centsDeviation));
  const secondHalfMeanCents = mean(secondHalf.map((record) => record.centsDeviation));
  const driftCents = secondHalfMeanCents - firstHalfMeanCents;

  const startMs = Date.parse(filtered[0]!.capturedAt);
  const endMs = Date.parse(filtered[filtered.length - 1]!.capturedAt);
  const spanMinutes = Number.isFinite(startMs) && Number.isFinite(endMs)
    ? Math.max((endMs - startMs) / 60_000, 0)
    : 0;

  const span = spanMinutes >= 1 ? ` за ${spanMinutes.toFixed(0)} хв` : '';

  if (Math.abs(driftCents) < noiseCents) {
    return {
      sampleCount: filtered.length,
      firstHalfMeanCents,
      secondHalfMeanCents,
      driftCents,
      spanMinutes,
      verdict: 'stable',
      sentence: `Стрій тримався${span}: різниця між половинами ${formatCents(driftCents, { signed: false })} — у межах похибки.`,
    };
  }

  const direction = driftCents > 0 ? 'вище' : 'нижче';
  // Для духового інструмента дрейф угору — це майже завжди нагрів, і це варто
  // назвати, а не лишати гравця гадати, що він робить не так.
  const hint = driftCents > 0
    ? ' Для духового інструмента це найчастіше нагрів корпуса.'
    : '';

  return {
    sampleCount: filtered.length,
    firstHalfMeanCents,
    secondHalfMeanCents,
    driftCents,
    spanMinutes,
    verdict: driftCents > 0 ? 'drifting-sharp' : 'drifting-flat',
    sentence: `Друга половина${span} була в середньому на ${formatCents(Math.abs(driftCents), { signed: false })} ${direction} за першу.${hint}`,
  };
}
