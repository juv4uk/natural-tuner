/**
 * Alternative visual modes for the tuner: hold ring, vibrato compass, harmonic ring.
 *
 * These are pure functions over measurements that already exist - a series of
 * `{tMs, centsOffTarget}` points and, for the spectral mode, a set of harmonic
 * magnitudes. Nothing here touches pitch detection: the point of the module is to
 * answer "how well is this note held?" and "is the pitch moving or is only the
 * waveform changing?", which are different questions from "what note is this".
 */

export interface PitchSample {
  /** Monotonic timestamp, milliseconds. */
  tMs: number;
  /** Deviation from the nearest target, in cents. Positive = sharp. */
  centsOffTarget: number;
  /** Optional detector confidence 0..1; samples below 0.3 are ignored. */
  confidence?: number;
}

export interface HoldRingOptions {
  /** Length of the history window, ms. Default 3000. */
  windowMs?: number;
  /** Half-width of the in-tune band, cents. Default 10. */
  toleranceCents?: number;
  /** A gap longer than this ends the current streak, ms. Default 250. */
  gapMs?: number;
  /**
   * What "now" is, ms. Silence is measured from here to the newest sample, so a
   * caller holding a stale buffer still sees the instrument go quiet.
   * Default: the newest sample's own timestamp.
   */
  nowMs?: number;
}

export type HoldVerdict = 'silent' | 'warming' | 'off' | 'wobbling' | 'holding';

export interface HoldRingState {
  /** Fraction of the window spent inside the tolerance band, 0..1. */
  inTuneFraction: number;
  /** The same fraction as an arc of the dial, degrees. */
  arcDeg: number;
  /** Length of the run of in-tune samples that reaches the newest sample, ms. */
  streakMs: number;
  /** Longest in-tune run anywhere in the window, ms. */
  bestStreakMs: number;
  /** Samples used, after confidence filtering. */
  sampleCount: number;
  /** Mean deviation over the window, cents. */
  meanCents: number;
  verdict: HoldVerdict;
}

const DEFAULT_HOLD: Required<Omit<HoldRingOptions, 'nowMs'>> = {
  windowMs: 3000,
  toleranceCents: 10,
  gapMs: 250,
};

function usable(samples: PitchSample[]): PitchSample[] {
  return samples.filter(
    (s) =>
      Number.isFinite(s.tMs) &&
      Number.isFinite(s.centsOffTarget) &&
      (s.confidence === undefined || s.confidence >= 0.3),
  );
}

/**
 * Hold ring: what share of the recent window was actually in tune, and how long
 * the current run of good intonation has lasted.
 *
 * The arc is a fraction of a full turn, so a player who holds a note perfectly
 * sees the ring complete; a player who wanders sees it stall.
 */
export function holdRingState(
  samples: PitchSample[],
  options: HoldRingOptions = {},
): HoldRingState {
  const { windowMs, toleranceCents, gapMs } = { ...DEFAULT_HOLD, ...options };
  const all = usable(samples);
  const nowMs = options.nowMs ?? (all.length > 0 ? all[all.length - 1].tMs : 0);
  const windowStartMs = nowMs - windowMs;
  const eligible = all.filter((sample) => sample.tMs <= nowMs);

  if (eligible.length === 0) {
    return {
      inTuneFraction: 0,
      arcDeg: 0,
      streakMs: 0,
      bestStreakMs: 0,
      sampleCount: 0,
      meanCents: 0,
      verdict: 'silent',
    };
  }

  // Keep the last sample before the window as a possible state at windowStart,
  // but count only observations whose timestamps fall inside the actual window.
  const firstAtOrAfterWindow = eligible.findIndex((sample) => sample.tMs >= windowStartMs);
  const timelineStart = firstAtOrAfterWindow < 0
    ? Math.max(0, eligible.length - 1)
    : Math.max(0, firstAtOrAfterWindow - 1);
  const timeline = eligible.slice(timelineStart);
  const sampleCount = eligible.filter((sample) => sample.tMs >= windowStartMs).length;

  let validDurationMs = 0;
  let inTuneDurationMs = 0;
  let weightedCents = 0;
  let currentStreakMs = 0;
  let streakEndMs: number | null = null;
  let bestStreakMs = 0;

  for (let index = 0; index < timeline.length; index += 1) {
    const sample = timeline[index]!;
    const nextSampleTime = timeline[index + 1]?.tMs ?? nowMs;
    const intervalStart = Math.max(sample.tMs, windowStartMs);
    // A measurement can only represent the signal until the next measurement,
    // and never beyond gapMs. The uncovered part of a long gap is not "in tune".
    const intervalEnd = Math.min(nextSampleTime, sample.tMs + gapMs, nowMs);
    const duration = Math.max(0, intervalEnd - intervalStart);
    if (duration <= 0) continue;

    validDurationMs += duration;
    weightedCents += sample.centsOffTarget * duration;
    const good = Math.abs(sample.centsOffTarget) <= toleranceCents;

    if (streakEndMs === null || intervalStart > streakEndMs + 1e-6) {
      currentStreakMs = 0;
    }

    if (good) {
      inTuneDurationMs += duration;
      currentStreakMs += duration;
      bestStreakMs = Math.max(bestStreakMs, currentStreakMs);
    } else {
      currentStreakMs = 0;
    }
    streakEndMs = intervalEnd;
  }

  const last = eligible[eligible.length - 1]!;
  const silenceMs = nowMs - last.tMs;
  const latestIsInTune = Math.abs(last.centsOffTarget) <= toleranceCents;
  const latestIntervalReachesNow = streakEndMs !== null &&
    Math.abs(streakEndMs - nowMs) <= 1e-6;
  const observedStartMs = Math.max(windowStartMs, eligible[0]!.tMs);
  const observedDurationMs = Math.max(0, nowMs - observedStartMs);
  const inTuneFraction = observedDurationMs > 0
    ? Math.min(1, Math.max(0, inTuneDurationMs / observedDurationMs))
    : 0;

  // A stale buffer must never report a current streak. Historical good time may
  // remain visible as a partial arc until it rolls out of the window.
  let streakMs = latestIsInTune && silenceMs <= gapMs && latestIntervalReachesNow
    ? currentStreakMs
    : 0;

  let verdict: HoldVerdict;
  if (silenceMs > gapMs) {
    verdict = 'silent';
    streakMs = 0;
  } else if (validDurationMs <= 0 || observedDurationMs < windowMs) {
    // The full rolling window has not elapsed yet. Show the partial arc, but
    // do not label a short, still-in-tune attack as an out-of-tune performance.
    verdict = 'warming';
  } else if (inTuneFraction >= 0.85) verdict = 'holding';
  else if (inTuneFraction >= 0.3) verdict = 'wobbling';
  else verdict = 'off';

  return {
    inTuneFraction,
    arcDeg: inTuneFraction * 360,
    streakMs,
    bestStreakMs,
    sampleCount,
    meanCents: validDurationMs > 0 ? weightedCents / validDurationMs : 0,
    verdict,
  };
}

export interface VibratoOptions {
  /** Detrend window, ms. Must exceed one vibrato period. Default 400. */
  detrendMs?: number;
  /** Plausible vibrato band, Hz. Default 3..9. */
  minRateHz?: number;
  maxRateHz?: number;
  /** Amplitude below which we call it "no vibrato", cents. Default 3. */
  minDepthCents?: number;
  /** Step between adjacent samples that counts as a new note, cents. Default 100. */
  jumpCents?: number;
}

export type VibratoVerdict =
  | 'none'
  | 'vibrato'
  | 'drift'
  | 'glide'
  | 'jump'
  | 'unstable'
  | 'silent';

export interface VibratoEstimate {
  /** Vibrato rate, Hz; null when no periodic component was found. */
  rateHz: number | null;
  /** Half peak-to-peak amplitude of the periodic part, cents. */
  depthCents: number;
  /** Slow trend of the underlying pitch, cents per second. */
  driftCentsPerSec: number;
  /** Normalised autocorrelation at the detected period, 0..1. */
  periodicity: number;
  verdict: VibratoVerdict;
  /**
   * Whether depth and rate mean anything. False for 'jump' and 'unstable': there
   * the numbers describe noise or a discontinuity, and a UI must not print them
   * as if the player had a vibrato of that size.
   */
  reliable: boolean;
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

/**
 * Vibrato compass: separate a periodic wobble from a slow drift.
 *
 * Detrending by a centred moving average removes the drift but keeps the wobble,
 * because the average window is chosen longer than one vibrato period. What is
 * left is the periodic part, whose rate comes from zero crossings and whose depth
 * is half the peak-to-peak amplitude. A fast, deep, regular signal is vibrato; a
 * slow one-way movement is drift; neither is "in tune" or "out of tune".
 */
export function vibratoEstimate(
  samples: PitchSample[],
  options: VibratoOptions = {},
): VibratoEstimate {
  const detrendMs = options.detrendMs ?? 400;
  const minRateHz = options.minRateHz ?? 3;
  const maxRateHz = options.maxRateHz ?? 9;
  const minDepthCents = options.minDepthCents ?? 3;

  const all = usable(samples);
  if (all.length < 4) {
    return {
      rateHz: null,
      depthCents: 0,
      driftCentsPerSec: 0,
      periodicity: 0,
      verdict: 'silent',
      reliable: false,
    };
  }

  // An octave jump is not a large vibrato. Cut the series at any step wider than
  // a whole tone and analyse only the segment that is still running; if that
  // segment is too young to hold a period, say so instead of inventing numbers.
  const jumpCents = options.jumpCents ?? 100;
  let segmentStart = 0;
  for (let i = 1; i < all.length; i += 1) {
    if (Math.abs(all[i].centsOffTarget - all[i - 1].centsOffTarget) > jumpCents) {
      segmentStart = i;
    }
  }
  const series = all.slice(segmentStart);
  const jumped = segmentStart > 0;
  // A jump matters while it is news. Once the new note has been held for a moment,
  // the useful answer is what that note is doing now, not that it once changed.
  const sinceJumpMs = jumped ? all[all.length - 1].tMs - series[0].tMs : Infinity;
  if (jumped && sinceJumpMs < 300) {
    return {
      rateHz: null,
      depthCents: 0,
      driftCentsPerSec: 0,
      periodicity: 0,
      verdict: 'jump',
      reliable: false,
    };
  }

  const values = series.map((s) => s.centsOffTarget);
  const times = series.map((s) => s.tMs);

  // Centred moving average = the drift; subtracting it leaves the wobble.
  const halfWindow = Math.max(1, Math.round(detrendMs / 2 / sampleStepMs(times)));
  const smooth: number[] = values.map((_, index) => {
    const from = Math.max(0, index - halfWindow);
    const to = Math.min(values.length - 1, index + halfWindow);
    let sum = 0;
    for (let i = from; i <= to; i += 1) sum += values[i];
    return sum / (to - from + 1);
  });
  const wobble = values.map((value, index) => value - smooth[index]);

  const amplitude = (Math.max(...wobble) - Math.min(...wobble)) / 2;
  const driftCentsPerSec = slopePerSecond(times, smooth);

  // Zero crossings of the detrended signal: two per period.
  const crossings: number[] = [];
  for (let i = 1; i < wobble.length; i += 1) {
    const previous = wobble[i - 1];
    const current = wobble[i];
    if (previous === 0 || (previous < 0 && current > 0) || (previous > 0 && current < 0)) {
      const span = current - previous;
      const fraction = span === 0 ? 0 : -previous / span;
      crossings.push(times[i - 1] + fraction * (times[i] - times[i - 1]));
    }
  }

  let rateHz: number | null = null;
  let periodicity = 0;
  if (crossings.length >= 4) {
    const halfPeriods: number[] = [];
    for (let i = 1; i < crossings.length; i += 1) {
      halfPeriods.push(crossings[i] - crossings[i - 1]);
    }
    const periodMs = 2 * median(halfPeriods);
    if (periodMs > 0) {
      const candidate = 1000 / periodMs;
      if (candidate >= minRateHz && candidate <= maxRateHz) {
        rateHz = candidate;
        periodicity = Math.max(0, autocorrelationAtLag(wobble, Math.round(periodMs / sampleStepMs(times))));
      }
    }
  }

  // A slide covers a wide interval and moves fast; a drift sags slowly inside a
  // narrow range; vibrato comes back. Excursion is what separates the first two:
  // without it, a long slow sag and a deliberate glissando look identical.
  const excursionCents = Math.abs(smooth[smooth.length - 1] - smooth[0]);
  const gliding =
    Math.abs(driftCentsPerSec) > 10 &&
    excursionCents >= 50 &&
    amplitude < Math.abs(driftCentsPerSec) * 0.15;

  let verdict: VibratoVerdict;
  if (gliding) {
    verdict = 'glide';
  } else if (amplitude < minDepthCents) {
    verdict = Math.abs(driftCentsPerSec) > 2 ? 'drift' : 'none';
  } else if (rateHz !== null && periodicity >= 0.5) {
    verdict = 'vibrato';
  } else {
    verdict = 'unstable';
  }

  return {
    rateHz,
    depthCents: amplitude,
    driftCentsPerSec,
    periodicity,
    verdict,
    // 'jump' returned early, so the only unreliable verdict left is 'unstable'.
    reliable: verdict !== 'unstable',
  };
}

function sampleStepMs(times: number[]): number {
  const deltas: number[] = [];
  for (let i = 1; i < times.length; i += 1) {
    const delta = times[i] - times[i - 1];
    if (delta > 0) deltas.push(delta);
  }
  return deltas.length > 0 ? median(deltas) : 1;
}

function slopePerSecond(times: number[], values: number[]): number {
  const n = times.length;
  if (n < 2) return 0;
  const meanT = times.reduce((a, b) => a + b, 0) / n;
  const meanV = values.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i += 1) {
    const dt = (times[i] - meanT) / 1000;
    num += dt * (values[i] - meanV);
    den += dt * dt;
  }
  return den === 0 ? 0 : num / den;
}

function autocorrelationAtLag(values: number[], lag: number): number {
  if (lag <= 0 || lag >= values.length) return 0;
  const n = values.length;
  const mean = values.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i += 1) {
    den += (values[i] - mean) ** 2;
    if (i + lag < n) num += (values[i] - mean) * (values[i + lag] - mean);
  }
  return den === 0 ? 0 : num / den;
}

export interface HarmonicRingOptions {
  /** Harmonics below this share of the strongest are treated as absent. Default 0.05. */
  floorRatio?: number;
  /**
   * Cosine distance above which the timbre counts as changed. Default 0.08: a
   * real harmonic swap sits near 0.15-0.4, detector noise stays under 0.05.
   */
  changeThreshold?: number;
}

export interface HarmonicRing {
  /** One entry per harmonic, angle in degrees clockwise from harmonic 1 at the top. */
  points: { harmonic: number; magnitude: number; radius: number; angleDeg: number }[];
  /** Magnitude-weighted mean harmonic number: brightness, 1 = pure sine. */
  centroidHarmonic: number;
  /** True when the normalised shape differs from the reference by more than the threshold. */
  timbreChanged: boolean;
  /** Cosine distance from the reference, 0 = identical shape. */
  distanceFromReference: number;
}

/**
 * Harmonic ring: the same dial, but the angle is the harmonic number and the
 * radius is that harmonic's strength. A pure tone lights one spoke at the top; a
 * flute-like tone lights a row of spokes; a saxophone lights many.
 *
 * The point of the mode is the comparison it makes possible: pitch can sit still
 * while this ring changes completely, and that is a timbre change, not a tuning
 * error. `distanceFromReference` is the number the UI reports for that.
 */
export function harmonicRingState(
  magnitudes: number[],
  reference?: number[],
  options: HarmonicRingOptions = {},
): HarmonicRing {
  const floorRatio = options.floorRatio ?? 0.05;
  const changeThreshold = options.changeThreshold ?? 0.08;

  const clean = magnitudes.map((m) => (Number.isFinite(m) && m > 0 ? m : 0));
  const peak = Math.max(...clean, 0);
  const count = clean.length;

  const points = clean.map((magnitude, index) => {
    const ratio = peak === 0 ? 0 : magnitude / peak;
    return {
      harmonic: index + 1,
      magnitude,
      radius: ratio < floorRatio ? 0 : ratio,
      angleDeg: count === 0 ? 0 : (index / count) * 360,
    };
  });

  const total = clean.reduce((a, b) => a + b, 0);
  const centroidHarmonic =
    total === 0 ? 0 : clean.reduce((sum, m, i) => sum + m * (i + 1), 0) / total;

  let distanceFromReference = 0;
  if (reference && reference.length === clean.length && total > 0) {
    const a = normalise(clean);
    const b = normalise(reference.map((m) => (Number.isFinite(m) && m > 0 ? m : 0)));
    const dot = a.reduce((sum, value, i) => sum + value * b[i], 0);
    distanceFromReference = 1 - dot;
  }

  return {
    points,
    centroidHarmonic,
    timbreChanged: distanceFromReference > changeThreshold,
    distanceFromReference,
  };
}

function normalise(values: number[]): number[] {
  const norm = Math.sqrt(values.reduce((sum, v) => sum + v * v, 0));
  return norm === 0 ? values.map(() => 0) : values.map((v) => v / norm);
}

/**
 * Canonical test scenarios, shared with the other visualisation experiments
 * (see issue #253). Ids and semantics come from the agreed contract so that four
 * independent prototypes can be compared on the same signals instead of on four
 * different sets of hand-picked curves.
 *
 * `harmonic-rich-stable-f0` is the one that matters most: the pitch does not move
 * at all, only the spectrum does. Any mode that shows movement there is showing
 * timbre, not intonation.
 */
export interface VisualScenario {
  id: string;
  label: string;
  /** Deviation from the target, cents, at a given moment of the run. */
  centsAt: (tMs: number) => number;
  /** Harmonic magnitudes for the spectral ring, normalised to the strongest. */
  harmonics: number[];
  /** Length of the run, ms. */
  durationMs: number;
  /** A silence starts here, ms; absent means the signal never drops. */
  dropoutAtMs?: number;
}

export const VISUAL_SCENARIOS: VisualScenario[] = [
  { id: 'stable-440', label: 'стабільний синус', durationMs: 3000, centsAt: () => 0, harmonics: [1, 0, 0, 0, 0, 0, 0, 0] },
  { id: 'stable-plus-5c', label: 'стала нота +5 ¢', durationMs: 3000, centsAt: () => 5, harmonics: [1, 0.05, 0, 0, 0, 0, 0, 0] },
  { id: 'slow-drift', label: 'повільне сповзання', durationMs: 3000, centsAt: (t) => (t / 1000) * 10, harmonics: [1, 0.2, 0.1, 0, 0, 0, 0, 0] },
  { id: 'vibrato-shallow', label: 'вібрато 4,5 Гц ±12 ¢', durationMs: 4000, centsAt: (t) => 12 * Math.sin((2 * Math.PI * 4.5 * t) / 1000), harmonics: [1, 0.3, 0.2, 0.1, 0, 0, 0, 0] },
  { id: 'vibrato-wide', label: 'вібрато 6 Гц ±25 ¢', durationMs: 3000, centsAt: (t) => 25 * Math.sin((2 * Math.PI * 6 * t) / 1000), harmonics: [1, 0.3, 0.2, 0.1, 0, 0, 0, 0] },
  { id: 'glissando', label: 'глісандо', durationMs: 3000, centsAt: (t) => -50 + (t / 3000) * 100, harmonics: [1, 0.4, 0.2, 0.1, 0, 0, 0, 0] },
  { id: 'octave-jump', label: 'стрибок на октаву', durationMs: 3000, centsAt: (t) => (t < 1500 ? 0 : 1200), harmonics: [1, 0.4, 0.3, 0.2, 0.1, 0, 0, 0] },
  { id: 'transient-attack', label: 'коротка атака 150 мс', durationMs: 150, centsAt: () => 0, harmonics: [1, 0.5, 0.3, 0.2, 0.1, 0.05, 0, 0] },
  { id: 'dropout', label: 'пауза від 1200 мс', durationMs: 1600, centsAt: () => 0, harmonics: [1, 0, 0, 0, 0, 0, 0, 0], dropoutAtMs: 1200 },
  { id: 'harmonic-rich-stable-f0', label: 'багатий тембр, стала F0', durationMs: 3000, centsAt: () => 2, harmonics: [1, 0.85, 0.7, 0.55, 0.42, 0.3, 0.2, 0.14] },
  { id: 'noisy-tracking', label: 'шум і нестабільний оцінювач', durationMs: 3000, centsAt: (t) => ((Math.sin(t * 12.9898) * 43758.5453) % 1) * 70 - 35, harmonics: [1, 0.6, 0.4, 0.3, 0.2, 0.1, 0.1, 0.05] },
];

/** Build a pitch series for a canonical scenario, one point per `stepMs`. */
export function scenarioSamples(scenario: VisualScenario, stepMs = 20): PitchSample[] {
  const out: PitchSample[] = [];
  for (let t = 0; t <= scenario.durationMs; t += stepMs) {
    // Once dropout starts, the detector emits no more pitch samples.
    if (scenario.dropoutAtMs !== undefined && t >= scenario.dropoutAtMs) break;
    out.push({ tMs: t, centsOffTarget: scenario.centsAt(t) });
  }
  return out;
}

export interface HoldRingGeometryOptions {
  /** Dial centre in SVG units. The app's dial uses a 360x360 viewBox. */
  centerX?: number;
  centerY?: number;
  /** Radius of the hold arc. Default 148: inside the note markers (135-153). */
  radius?: number;
  /** Radius of the inner streak ring. Default 44, clear of a central readout. */
  streakRadius?: number;
}

export interface HoldRingGeometry {
  /** Arc describing the in-tune fraction, dial angles: 0 deg at 12 o'clock, clockwise. */
  arc: { startAngleDeg: number; endAngleDeg: number; radius: number };
  /** Position of the "now" marker at the end of the arc. */
  marker: { x: number; y: number };
  /** Inner ring radius and its stroke width, which grows with the current streak. */
  streak: { radius: number; strokeWidth: number };
  center: { x: number; y: number };
}

const DEFAULTS_GEOMETRY: Required<HoldRingGeometryOptions> = {
  centerX: 180,
  centerY: 180,
  radius: 148,
  streakRadius: 44,
};

/**
 * Turn a hold-ring state into dial coordinates, so the shell can draw it without
 * knowing the maths.
 *
 * Angles follow the app's dial: 0 degrees is 12 o'clock and values grow clockwise,
 * which is what `frequencyToDialAngle` already produces. The renderer only has to
 * rotate by -90 degrees for SVG.
 */
export function holdRingGeometry(
  state: HoldRingState,
  options: HoldRingGeometryOptions = {},
): HoldRingGeometry {
  const { centerX, centerY, radius, streakRadius } = { ...DEFAULTS_GEOMETRY, ...options };
  const sweep = Math.max(0, Math.min(360, state.arcDeg));
  const endAngleDeg = sweep;

  return {
    arc: { startAngleDeg: 0, endAngleDeg, radius },
    marker: pointAtAngle(centerX, centerY, radius, endAngleDeg),
    streak: {
      radius: streakRadius,
      // A three-second streak is the widest the inner ring gets; longer adds nothing.
      strokeWidth: Math.max(1, (streakRadius * 0.5 * Math.min(1, state.streakMs / 3000))),
    },
    center: { x: centerX, y: centerY },
  };
}

/**
 * SVG path for the hold arc. A complete ring cannot be drawn as a single arc -
 * start and end coincide and the renderer draws nothing - so the full case is
 * emitted as two half circles, and an empty one as an empty path.
 */
export function holdRingArcPath(
  state: HoldRingState,
  options: HoldRingGeometryOptions = {},
): string {
  const { centerX, centerY, radius } = { ...DEFAULTS_GEOMETRY, ...options };
  const sweep = Math.max(0, Math.min(360, state.arcDeg));

  if (sweep <= 0) return '';
  if (sweep >= 359.999) {
    const top = pointAtAngle(centerX, centerY, radius, 0);
    const bottom = pointAtAngle(centerX, centerY, radius, 180);
    return `M ${round(top.x)} ${round(top.y)} A ${radius} ${radius} 0 0 1 ${round(bottom.x)} ${round(bottom.y)} A ${radius} ${radius} 0 0 1 ${round(top.x)} ${round(top.y)}`;
  }

  const start = pointAtAngle(centerX, centerY, radius, 0);
  const end = pointAtAngle(centerX, centerY, radius, sweep);
  const largeArc = sweep > 180 ? 1 : 0;
  return `M ${round(start.x)} ${round(start.y)} A ${radius} ${radius} 0 ${largeArc} 1 ${round(end.x)} ${round(end.y)}`;
}

function pointAtAngle(centerX: number, centerY: number, radius: number, angleDeg: number) {
  const radians = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: centerX + Math.cos(radians) * radius,
    y: centerY + Math.sin(radians) * radius,
  };
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}
