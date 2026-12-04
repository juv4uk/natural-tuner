/**
 * Чи утворюють виміряні піки **один** звук, чи це різні режими.
 *
 * Це питання, на яке дослідження акустики нашого інструмента не дало відповіді:
 * повідомлені три «режими» (≈177,5 / 480 / 705,5 Гц) — це не три часткові тони
 * одного спектра, а три окремі стани збудження, отримані губами й тиском. Доки
 * немає запису одного сталого тону, невідомо, чи 480 Гц присутній у звуці з
 * основною 177,5 Гц.
 *
 * Модуль відповідає рівно на це й **не більше**: чи лягають піки на непарну
 * серію якоїсь основної ноти, і наскільки добре. Він не називає ноту, не
 * вирішує, який режим «справжній», і не приховує, коли доказів замало.
 *
 * Чому непарна серія: циліндричний корпус, закритий на тростинному кінці, дає
 * лише непарні гармоніки — f, 3f, 5f. Конічний дав би повну серію, і тоді той
 * самий набір піків лягав би на іншу основну.
 */

export interface SpectrumPeak {
  frequencyHz: number;
  /** Рівень у дБ відносно найсильнішого піка; для зважування збігу. */
  levelDb?: number;
}

export interface PartialMatch {
  /** Номер непарної гармоніки: 1, 3, 5, 7… */
  partial: number;
  /** Частота піка, Гц. */
  peakHz: number;
  /** Наскільки пік відхилився від ідеальної гармоніки, у центах. */
  cents: number;
}

export interface OddSeriesFit {
  fundamentalHz: number;
  /** True only when an observed peak matched the first partial (the fundamental itself). */
  fundamentalObserved: boolean;
  /** Скільки піків уклалося в серію. */
  matched: number;
  /** Скільком пікам серія могла відповідати взагалі. */
  total: number;
  /** Середнє абсолютне відхилення збіглих піків, у центах. */
  meanAbsCents: number;
  /** Найбільше відхилення серед збіглих, у центах. */
  worstCents: number;
  matches: PartialMatch[];
}

export interface FitOptions {
  /** Допустиме відхилення піка від ідеальної гармоніки, у центах. */
  toleranceCents?: number;
  /** Скільки непарних гармонік перевіряти. */
  maxPartial?: number;
}

const DEFAULT_TOLERANCE_CENTS = 45;
const DEFAULT_MAX_PARTIAL = 9;

/**
 * Наскільки добре набір піків лягає на непарну серію заданої основної ноти.
 *
 * Один пік може відповідати лише одній гармоніці: якщо два піки претендують на
 * ту саму, береться ближчий. Інакше «збіг» зараховувався б двічі за один і той
 * самий факт.
 */
export function fitOddSeries(
  peaks: readonly SpectrumPeak[],
  fundamentalHz: number,
  options: FitOptions = {},
): OddSeriesFit {
  if (!Number.isFinite(fundamentalHz) || fundamentalHz <= 0) {
    throw new RangeError('Основна нота мусить бути додатною частотою.');
  }
  const toleranceCents = options.toleranceCents ?? DEFAULT_TOLERANCE_CENTS;
  const maxPartial = options.maxPartial ?? DEFAULT_MAX_PARTIAL;
  if (!(toleranceCents > 0) || !Number.isInteger(maxPartial) || maxPartial < 1) {
    throw new RangeError('Допуск мусить бути додатним, а кількість гармонік — цілим числом ≥ 1.');
  }

  const usable = peaks.filter(
    (peak) => Number.isFinite(peak.frequencyHz) && peak.frequencyHz > 0,
  );

  // Кандидати: для кожного піка — найближча непарна гармоніка в межах допуску.
  const candidates: Array<{ partial: number; peakHz: number; cents: number }> = [];
  for (const peak of usable) {
    let best: { partial: number; peakHz: number; cents: number } | null = null;
    for (let index = 0; index < maxPartial; index += 1) {
      const partial = 2 * index + 1;
      const ideal = fundamentalHz * partial;
      const cents = 1200 * Math.log2(peak.frequencyHz / ideal);
      if (Math.abs(cents) > toleranceCents) continue;
      if (best === null || Math.abs(cents) < Math.abs(best.cents)) {
        best = { partial, peakHz: peak.frequencyHz, cents };
      }
    }
    if (best !== null) candidates.push(best);
  }

  // Один пік на гармоніку: інакше збіг зараховувався б двічі.
  candidates.sort((a, b) => Math.abs(a.cents) - Math.abs(b.cents));
  const takenPartials = new Set<number>();
  const matches: PartialMatch[] = [];
  for (const candidate of candidates) {
    if (takenPartials.has(candidate.partial)) continue;
    takenPartials.add(candidate.partial);
    matches.push(candidate);
  }
  matches.sort((a, b) => a.partial - b.partial);

  const meanAbsCents = matches.length === 0
    ? Number.POSITIVE_INFINITY
    : matches.reduce((sum, match) => sum + Math.abs(match.cents), 0) / matches.length;
  const worstCents = matches.length === 0
    ? Number.POSITIVE_INFINITY
    : Math.max(...matches.map((match) => Math.abs(match.cents)));

  return {
    fundamentalHz,
    matched: matches.length,
    total: usable.length,
    meanAbsCents,
    worstCents,
    fundamentalObserved: matches.some((match) => match.partial === 1),
    matches,
  };
}

/**
 * Порівняти названі гіпотези — так, як їх сформулював паспорт інструмента.
 *
 * Повертає рівно те, що можна сказати: скільки піків уклалося й наскільки
 * точно. Не «правильну відповідь»: за трьох піків будь-який висновок буде
 * слабким, і це має бути видно з чисел, а не з формулювання.
 */
export function compareHypotheses(
  peaks: readonly SpectrumPeak[],
  hypotheses: ReadonlyArray<{ label: string; fundamentalHz: number }>,
  options: FitOptions = {},
): Array<{ label: string; fit: OddSeriesFit }> {
  return hypotheses.map((hypothesis) => ({
    label: hypothesis.label,
    fit: fitOddSeries(peaks, hypothesis.fundamentalHz, options),
  }));
}

/**
 * Чи вистачає доказів, щоб узагалі щось стверджувати.
 *
 * Два збіги — це збіг, а не доказ: дві точки завжди можна провести через будь-яку
 * гіпотезу. Поріг навмисний і низький: краще сказати «замало», ніж показати
 * впевнене число, якого дані не тримають.
 */
export function hasEnoughEvidence(fit: OddSeriesFit): boolean {
  return fit.matched >= 3 && fit.meanAbsCents <= 25;
}

/**
 * Відновити кандидати F₀ з будь-якого непарного часткового піка й повернути
 * найкращі накладання на серію. Фундамент може бути слабшим за 3f/5f/7f.
 *
 * Навіщо перебір: паспорт інструмента називає три «режими», і питання не в тому,
 * який із них правильний, а в тому, **скільки піків узагалі утворюють одну
 * серію**. Відповідь дає перебір, а не припущення.
 */
export function rankSeriesFits(
  peaks: readonly SpectrumPeak[],
  options: FitOptions & {
    maxCandidates?: number;
    minFundamentalHz?: number;
    maxFundamentalHz?: number;
    candidateMergeToleranceCents?: number;
  } = {},
): OddSeriesFit[] {
  const maxCandidates = options.maxCandidates ?? 8;
  const minFundamentalHz = options.minFundamentalHz ?? 40;
  const maxFundamentalHz = options.maxFundamentalHz ?? 1_500;
  const candidateMergeToleranceCents = options.candidateMergeToleranceCents ?? 5;
  const maxPartial = options.maxPartial ?? DEFAULT_MAX_PARTIAL;

  if (!Number.isInteger(maxCandidates) || maxCandidates < 1 || maxCandidates > 64) {
    throw new RangeError('Кількість кандидатів має бути цілим числом 1…64.');
  }
  if (
    !Number.isFinite(minFundamentalHz) ||
    !Number.isFinite(maxFundamentalHz) ||
    minFundamentalHz <= 0 ||
    maxFundamentalHz <= minFundamentalHz
  ) {
    throw new RangeError('Діапазон кандидатів F₀ має бути додатним і зростати.');
  }
  if (
    !Number.isFinite(candidateMergeToleranceCents) ||
    candidateMergeToleranceCents < 0 ||
    candidateMergeToleranceCents > 1_200
  ) {
    throw new RangeError('Допуск об’єднання кандидатів має бути в межах 0…1200 ¢.');
  }
  if (!Number.isInteger(maxPartial) || maxPartial < 1) {
    throw new RangeError('Кількість непарних часткових має бути цілим числом ≥ 1.');
  }

  const usable = peaks.filter(
    (peak) => Number.isFinite(peak.frequencyHz) && peak.frequencyHz > 0,
  );
  if (usable.length === 0) return [];

  // A fundamental does not have to create the tallest (or even a visible) FFT
  // peak. Propose it from every observed odd partial, not only from peakHz / 1.
  const proposed: number[] = [];
  for (const peak of usable) {
    for (let index = 0; index < maxPartial; index += 1) {
      const partial = 2 * index + 1;
      const candidateHz = peak.frequencyHz / partial;
      if (candidateHz >= minFundamentalHz && candidateHz <= maxFundamentalHz) {
        proposed.push(candidateHz);
      }
    }
  }
  if (proposed.length === 0) return [];

  // Merge near-identical hypotheses in log-frequency space. This avoids
  // showing one candidate several times when 3f/3, 5f/5 and 7f/7 agree.
  const sortedLogCandidates = proposed
    .map((frequencyHz) => Math.log2(frequencyHz))
    .sort((a, b) => a - b);
  const clusters: number[][] = [];
  for (const logHz of sortedLogCandidates) {
    const current = clusters[clusters.length - 1];
    if (!current) {
      clusters.push([logHz]);
      continue;
    }
    const center = current.reduce((sum, value) => sum + value, 0) / current.length;
    const differenceCents = 1_200 * Math.abs(logHz - center);
    if (differenceCents <= candidateMergeToleranceCents) {
      current.push(logHz);
    } else {
      clusters.push([logHz]);
    }
  }
  const candidateFrequencies = clusters.map((cluster) => {
    const sorted = cluster.slice().sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);
    const medianLogHz = sorted.length % 2 === 0
      ? (sorted[middle - 1]! + sorted[middle]!) / 2
      : sorted[middle]!;
    return 2 ** medianLogHz;
  });

  const fits = candidateFrequencies.map((frequencyHz) => fitOddSeries(usable, frequencyHz, options));
  return fits.sort((a, b) => {
    if (b.matched !== a.matched) return b.matched - a.matched;
    // Do not let floating-point noise decide between equivalent exact fits.
    const errorDifference = a.meanAbsCents - b.meanAbsCents;
    if (Math.abs(errorDifference) > 0.001) return errorDifference;
    if (a.fundamentalObserved !== b.fundamentalObserved) return a.fundamentalObserved ? -1 : 1;
    // When the evidence is still tied, prefer the lower-order partial series.
    // This is only a display/ranking heuristic; it never increases evidence.
    const aPartialSum = a.matches.reduce((sum, match) => sum + match.partial, 0);
    const bPartialSum = b.matches.reduce((sum, match) => sum + match.partial, 0);
    if (aPartialSum !== bPartialSum) return aPartialSum - bPartialSum;
    return a.fundamentalHz - b.fundamentalHz;
  }).slice(0, maxCandidates);
}
