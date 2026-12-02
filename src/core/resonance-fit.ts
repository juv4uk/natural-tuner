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
 * Перебрати кандидатів в основну ноту серед самих піків і повернути найкращі
 * накладання на непарну серію.
 *
 * Навіщо перебір: паспорт інструмента називає три «режими», і питання не в тому,
 * який із них правильний, а в тому, **скільки піків узагалі утворюють одну
 * серію**. Відповідь дає перебір, а не припущення.
 */
export interface SeriesHypothesis extends OddSeriesFit {
  /**
   * Чи був у спектрі пік на першій гармоніці.
   *
   * `false` означає, що основа виведена з вищих непарних часткових, а не
   * виміряна. Це різні твердження, і UI не має права подавати друге за перше.
   */
  fundamentalObserved: boolean;
}

export interface RankOptions extends FitOptions {
  /** Нижня межа правдоподібного регістра для кандидата в основну, Гц. */
  minFundamentalHz?: number;
  /** Верхня межа, Гц. */
  maxFundamentalHz?: number;
  /** Гіпотези ближчі за це, у центах, вважаються однією. */
  mergeCents?: number;
}

const DEFAULT_MIN_FUNDAMENTAL_HZ = 40;
const DEFAULT_MAX_FUNDAMENTAL_HZ = 4000;
const DEFAULT_MERGE_CENTS = 15;

function centsBetween(first: number, second: number): number {
  return 1200 * Math.log2(first / second);
}

/**
 * Знайти кандидатів в основну ноту, коли самої основи в спектрі може не бути.
 *
 * Попередня версія перебирала лише самі піки. Для закритого циліндра цього
 * мало: тростина збуджує непарні часткові, і основа часто слабка або зовсім
 * не проходить поріг піка — тоді найнижчий видимий пік це 3f, і «перебрати
 * піки» означає шукати основний тон утрьох від справжнього.
 *
 * Тому гіпотеза будується з кожного піка, поділеного на кожен непарний номер.
 * Майже однакові гіпотези зливаються в центах, бо 3f/3 і 5f/5 — це та сама
 * нота, а не дві.
 *
 * Функція повертає ранжовані гіпотези й **не вирішує**, яка з них правильна:
 * `fundamentalObserved` каже лише те, чи основа була серед піків.
 */
export function rankSeriesFits(
  peaks: readonly SpectrumPeak[],
  options: RankOptions = {},
): SeriesHypothesis[] {
  const minHz = options.minFundamentalHz ?? DEFAULT_MIN_FUNDAMENTAL_HZ;
  const maxHz = options.maxFundamentalHz ?? DEFAULT_MAX_FUNDAMENTAL_HZ;
  const mergeCents = options.mergeCents ?? DEFAULT_MERGE_CENTS;
  const maxPartial = options.maxPartial ?? DEFAULT_MAX_PARTIAL;
  const toleranceCents = options.toleranceCents ?? DEFAULT_TOLERANCE_CENTS;

  if (!(minHz > 0) || !(maxHz > minHz)) {
    throw new RangeError('Plausible fundamental range must be positive and ordered.');
  }
  if (!(mergeCents > 0)) {
    throw new RangeError('mergeCents must be positive.');
  }

  const usable = peaks.filter(
    (peak) => Number.isFinite(peak.frequencyHz) && peak.frequencyHz > 0,
  );
  if (usable.length === 0) return [];

  const oddPartials: number[] = [];
  for (let partial = 1; partial <= maxPartial; partial += 2) oddPartials.push(partial);

  const hypotheses: number[] = [];
  for (const peak of usable) {
    for (const partial of oddPartials) {
      const candidate = peak.frequencyHz / partial;
      if (candidate >= minHz && candidate <= maxHz) hypotheses.push(candidate);
    }
  }
  if (hypotheses.length === 0) return [];

  // Merge in cents, not in Hz: at 80 Hz a 15-cent window is 0.7 Hz, at 800 Hz it
  // is 7 Hz, and a fixed Hz window would merge everything at the bottom.
  const clusters: number[][] = [];
  for (const candidate of hypotheses.sort((a, b) => a - b)) {
    const last = clusters[clusters.length - 1];
    if (last && Math.abs(centsBetween(candidate, last[last.length - 1]!)) <= mergeCents) {
      last.push(candidate);
    } else {
      clusters.push([candidate]);
    }
  }

  const fits = clusters.map((cluster) => {
    const middle = cluster[Math.floor(cluster.length / 2)]!;
    const fit = fitOddSeries(usable, middle, options);
    const fundamentalObserved = usable.some(
      (peak) => Math.abs(centsBetween(peak.frequencyHz, fit.fundamentalHz)) <= toleranceCents,
    );
    return { ...fit, fundamentalObserved };
  });

  return fits.sort((a, b) => {
    if (b.matched !== a.matched) return b.matched - a.matched;
    if (a.meanAbsCents !== b.meanAbsCents) return a.meanAbsCents - b.meanAbsCents;
    // A hypothesis that explains the same number of peaks but actually saw its
    // own fundamental is the stronger reading of the same evidence.
    if (a.fundamentalObserved !== b.fundamentalObserved) return a.fundamentalObserved ? -1 : 1;
    return a.fundamentalHz - b.fundamentalHz;
  });
}
