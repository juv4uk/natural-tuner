/**
 * Beating between two simultaneous tones, computed from their partials.
 *
 * `interval.ts` reports `beatHz` as the difference of the two fundamentals. That is
 * the beat rate only when the two notes are nearly the same pitch - a detuned
 * unison. For a real interval it is not: a pure fifth A4-E5 has fundamentals
 * 216 Hz apart, yet it does not beat at 216 Hz, because 3 x 432 = 2 x 648 exactly
 * and the partials that would interfere coincide.
 *
 * Beating comes from partials that are close but not equal. This module finds those
 * pairs and reports their rate, which is what a player actually hears as roughness.
 */

export interface PartialBeat {
  /** Harmonic number of the lower tone. */
  lowerHarmonic: number;
  /** Harmonic number of the upper tone. */
  upperHarmonic: number;
  /** Frequencies of the two partials, Hz. */
  lowerHz: number;
  upperHz: number;
  /** |lowerHz - upperHz|, the rate at which the two partials beat, Hz. */
  beatHz: number;
  /** How far apart the partials are, cents. 0 means they coincide exactly. */
  centsApart: number;
  /**
   * True when the pair falls inside one critical band, so the listener hears
   * roughness rather than two separate tones.
   */
  withinCriticalBand: boolean;
}

export interface BeatingReport {
  /** Every partial pair closer than the search window, lowest harmonics first. */
  partials: PartialBeat[];
  /**
   * The pair that decides how the interval sounds: the lowest partials that come
   * within the search window. Null when those partials coincide exactly, which is
   * what "in tune" means - higher partials may still be rough, but the interval
   * itself is consonant.
   */
  audible: PartialBeat | null;
  /** Beat rate of that deciding pair, Hz. Null when it coincides. */
  slowestBeatHz: number | null;
  /**
   * How many higher partial pairs sit inside a critical band without coinciding.
   * Even exact ratios show some of these; the count is the honest measure of
   * residual roughness, not a verdict on the interval.
   */
  roughnessCount: number;
}

export interface BeatingOptions {
  /**
   * Highest harmonic considered. Default 16.
   *
   * The default must reach 15 so that 15/8 - the major seventh of the table - can
   * be seen to coincide. Ratios whose simplest pair needs higher harmonics (45/32
   * needs 45 and 32) cannot coincide inside any practical window, which is exactly
   * why a tritone is rough rather than consonant.
   */
  maxHarmonic?: number;
  /**
   * Partials further apart than this many cents are not treated as a beat pair.
   * Default 50 cents: beyond that the two partials are heard as separate pitches.
   */
  windowCents?: number;
}

/**
 * Critical bandwidth, a working approximation: roughly 15 % of the centre
 * frequency below 500 Hz, falling to about 10 % above. Not the exact
 * Plomp-Levelt curve - enough to separate "rough" from "two tones".
 */
export function criticalBandwidthHz(frequencyHz: number): number {
  return frequencyHz < 500 ? frequencyHz * 0.15 : frequencyHz * 0.1;
}

/**
 * Find the partial pairs of two tones that are close enough to beat.
 *
 * A perfect 3/2 fifth gives coincident partials (3f = 2g) and no beating; a fifth
 * stretched by a few cents gives a slow beat on those same partials, and that rate
 * is what the ear reports as "out of tune".
 */
export function beatingBetween(
  lowerHz: number,
  upperHz: number,
  options: BeatingOptions = {},
): BeatingReport {
  const maxHarmonic = options.maxHarmonic ?? 16;
  const windowCents = options.windowCents ?? 50;

  for (const [label, value] of [
    ['lower frequency', lowerHz],
    ['upper frequency', upperHz],
  ] as const) {
    if (!Number.isFinite(value) || value <= 0) {
      throw new RangeError(`${label} must be a positive finite number.`);
    }
  }

  const low = Math.min(lowerHz, upperHz);
  const high = Math.max(lowerHz, upperHz);
  const partials: PartialBeat[] = [];

  for (let lowerHarmonic = 1; lowerHarmonic <= maxHarmonic; lowerHarmonic += 1) {
    const lowPartial = low * lowerHarmonic;
    for (let upperHarmonic = 1; upperHarmonic <= maxHarmonic; upperHarmonic += 1) {
      const highPartial = high * upperHarmonic;
      const centsApart = Math.abs(1200 * Math.log2(highPartial / lowPartial));
      if (centsApart > windowCents) continue;
      const beatHz = Math.abs(highPartial - lowPartial);
      partials.push({
        lowerHarmonic,
        upperHarmonic,
        lowerHz: lowPartial,
        upperHz: highPartial,
        beatHz,
        centsApart,
        withinCriticalBand: beatHz <= criticalBandwidthHz((lowPartial + highPartial) / 2),
      });
    }
  }

  partials.sort((a, b) => a.lowerHarmonic + a.upperHarmonic - (b.lowerHarmonic + b.upperHarmonic));

  // A coincident partial pair anywhere in the window means the interval IS that
  // ratio, and a ratio that coincides is consonant - 9/5 has its coincidence at
  // harmonics 9 and 5 even though a lower near-miss (7:4) sits inside the window.
  // Only when nothing coincides does the lowest pair decide the beat rate.
  const coincident = partials.some((p) => p.beatHz <= 1e-9);
  const deciding = partials[0] ?? null;
  const inBand = partials.filter((p) => p.withinCriticalBand && p.beatHz > 1e-9);

  return {
    partials,
    audible: coincident || deciding === null ? null : deciding,
    slowestBeatHz: coincident || deciding === null ? null : deciding.beatHz,
    roughnessCount: inBand.length,
  };
}

export interface WolfInterval {
  firstLabel: string;
  secondLabel: string;
  cents: number;
  /** How many whole octaves the interval spans; the ratio below is folded into one. */
  octaves: number;
  /** The simple ratio this interval is closest to, as "n/m". */
  nearestRatio: string;
  /** Complexity of that ratio: 0 for 1/1, 2 for 3/2, 9 for 216/125. */
  nearestComplexity: number;
  /** Signed distance to that ratio, cents. The larger the worse the interval. */
  deviationCents: number;
  /** Audible beat rate of the closest non-coincident partial pair, Hz. */
  beatHz: number | null;
}

export interface WolfMap {
  /** Every pair, sorted by absolute deviation: the worst intervals first. */
  intervals: WolfInterval[];
  /** The worst interval in the set: the "wolf". */
  worst: WolfInterval | null;
  /** Pairs whose deviation is zero: exactly consonant. */
  purePairs: number;
}

/**
 * Every 5-limit ratio inside one octave, generated rather than hand-listed.
 *
 * A hand-written list is a trap: stacking two ratios the table already contains can
 * produce a new 5-limit interval that the list does not know, and the map then calls
 * a perfectly smooth interval a wolf. Generating from 2^a 3^b 5^c avoids that, and
 * the complexity |a|+|b|+|c| is the honest measure of how simple the ratio is.
 */
export interface SimpleRatio {
  text: string;
  value: number;
  /** Sum of the absolute exponents: 1/1 is 0, 3/2 is 2, 216/125 is 9. */
  complexity: number;
}

function buildFiveLimitRatios(): SimpleRatio[] {
  const byValue = new Map<string, SimpleRatio>();
  // b and c must reach 4: the syntonic comma 81/80 is 2^-4 3^4 5^-1, and leaving it
  // out makes the map call the most important interval in 5-limit tuning unknown.
  for (let a = -8; a <= 8; a += 1) {
    for (let b = -4; b <= 4; b += 1) {
      for (let c = -4; c <= 4; c += 1) {
        const raw = Math.pow(2, a) * Math.pow(3, b) * Math.pow(5, c);
        if (!Number.isFinite(raw) || raw <= 0) continue;
        // Fold into one octave.
        const octaves = Math.floor(Math.log2(raw) + 1e-12);
        const value = raw / Math.pow(2, octaves);
        if (value < 1 - 1e-9 || value >= 2 - 1e-9) continue;
        const complexity = Math.abs(a) + Math.abs(b) + Math.abs(c);
        const numerator = Math.round(value * 1000) / 1000;
        const key = numerator.toFixed(6);
        const previous = byValue.get(key);
        if (previous && previous.complexity <= complexity) continue;
        const text = ratioText(a, b, c, octaves);
        byValue.set(key, { text, value, complexity });
      }
    }
  }
  return [...byValue.values()].sort((x, y) => x.value - y.value);
}

function ratioText(a: number, b: number, c: number, octaves: number): string {
  // Fold the octave shift back in so the printed ratio is the real one.
  let numerator = 1;
  let denominator = 1;
  const apply = (base: number, exponent: number) => {
    for (let i = 0; i < Math.abs(exponent); i += 1) {
      if (exponent > 0) numerator *= base;
      else denominator *= base;
    }
  };
  // value = raw / 2^octaves, so the printed exponent is a - octaves.
  apply(2, a - octaves);
  apply(3, b);
  apply(5, c);
  return `${numerator}/${denominator}`;
}

const CANDIDATE_RATIOS: SimpleRatio[] = buildFiveLimitRatios();

/**
 * Map how far every pair of a profile sits from the nearest simple ratio, and how
 * fast it beats.
 *
 * This is the honest version of the "wolf interval" idea: a number per pair, not a
 * metaphor. In a 5-limit profile anchored on A the fifth A-E is exact (0 cents,
 * no beat) while the same fifth taken from another degree is not, and the map says
 * by how much.
 */
export function wolfMap(
  notes: { label: string; frequencyHz: number }[],
  options: BeatingOptions = {},
): WolfMap {
  const intervals: WolfInterval[] = [];

  for (let i = 0; i < notes.length; i += 1) {
    for (let j = i + 1; j < notes.length; j += 1) {
      const first = notes[i];
      const second = notes[j];
      if (!(first.frequencyHz > 0) || !(second.frequencyHz > 0)) continue;

      const ratio = second.frequencyHz / first.frequencyHz;
      const cents = 1200 * Math.log2(ratio);

      // Fold into one octave before comparing. Without this, a note two octaves up
      // is "nearest" to 1/1 with a deviation of -2400 cents, which is nonsense:
      // the octave count is structure, not error.
      const octaves = Math.floor(Math.log2(ratio) + 1e-12);
      const folded = ratio / Math.pow(2, octaves);

      let nearest = CANDIDATE_RATIOS[0];
      let best = Infinity;
      for (const candidate of CANDIDATE_RATIOS) {
        const distance = Math.abs(1200 * Math.log2(folded / candidate.value));
        if (distance < best) {
          best = distance;
          nearest = candidate;
        }
      }

      const beating = beatingBetween(first.frequencyHz, second.frequencyHz, options);
      intervals.push({
        firstLabel: first.label,
        secondLabel: second.label,
        cents,
        octaves,
        nearestRatio: nearest.text,
        nearestComplexity: nearest.complexity,
        deviationCents: 1200 * Math.log2(folded / nearest.value),
        beatHz: beating.slowestBeatHz,
      });
    }
  }

  intervals.sort((a, b) => Math.abs(b.deviationCents) - Math.abs(a.deviationCents));

  return {
    intervals,
    worst: intervals[0] ?? null,
    purePairs: intervals.filter((i) => Math.abs(i.deviationCents) < 0.01).length,
  };
}

export interface IntervalBeatingDisplay {
  /**
   * Beat rate of the partial pair that decides the interval, Hz. Null when that
   * pair coincides, which is what a pure interval is.
   */
  beatHz: number | null;
  /** Ready to render: a rate, or the word for "none". */
  text: string;
  /**
   * The number the interval panel shows today - the gap between the fundamentals.
   * Kept so the difference is visible in one object: for a pure fifth this is
   * 216 Hz while the real beat rate is none at all.
   */
  fundamentalGapHz: number;
}

/**
 * What the interval panel should display in place of the fundamental gap.
 *
 * `interval.ts` reports `beatHz` as |f2 - f1|, which is right only for a detuned
 * unison. For any real interval the ear hears beating between partials, and for a
 * pure ratio there is none. This function returns both numbers so a caller can
 * swap the display without losing the old one.
 */
export function intervalBeatingDisplay(
  firstHz: number,
  secondHz: number,
  options: BeatingOptions = {},
): IntervalBeatingDisplay {
  const report = beatingBetween(firstHz, secondHz, options);
  const beatHz = report.slowestBeatHz;
  return {
    beatHz,
    text: beatHz === null ? 'немає (чисте відношення)' : `${beatHz.toFixed(2)} Гц`,
    fundamentalGapHz: Math.abs(secondHz - firstHz),
  };
}
