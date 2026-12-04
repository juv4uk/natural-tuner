export interface Spectrum {
  /** Width of one bin, in hertz. */
  binHz: number;
  /** Magnitudes for bins `0 .. fftSize / 2 - 1`. */
  magnitudes: Float64Array;
  fftSize: number;
}

export interface HarmonicPeak {
  /** Partial number: 1 is the fundamental. */
  partial: number;
  expectedHz: number;
  peakHz: number;
  magnitude: number;
  /** Level relative to the strongest observed partial, in dB. */
  relativeDb: number;
  /** Distance between the measured peak and `n × f0`, in cents. */
  cents: number;
}

function fftInPlace(re: Float64Array, im: Float64Array): void {
  const size = re.length;
  for (let i = 1, j = 0; i < size; i += 1) {
    let bit = size >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      const reTmp = re[i]!;
      re[i] = re[j]!;
      re[j] = reTmp;
      const imTmp = im[i]!;
      im[i] = im[j]!;
      im[j] = imTmp;
    }
  }

  for (let length = 2; length <= size; length <<= 1) {
    const angle = (-2 * Math.PI) / length;
    const stepRe = Math.cos(angle);
    const stepIm = Math.sin(angle);
    const half = length >> 1;
    for (let start = 0; start < size; start += length) {
      let curRe = 1;
      let curIm = 0;
      for (let offset = 0; offset < half; offset += 1) {
        const evenRe = re[start + offset]!;
        const evenIm = im[start + offset]!;
        const oddRe = re[start + offset + half]!;
        const oddIm = im[start + offset + half]!;
        const rotatedRe = oddRe * curRe - oddIm * curIm;
        const rotatedIm = oddRe * curIm + oddIm * curRe;
        re[start + offset] = evenRe + rotatedRe;
        im[start + offset] = evenIm + rotatedIm;
        re[start + offset + half] = evenRe - rotatedRe;
        im[start + offset + half] = evenIm - rotatedIm;
        const nextRe = curRe * stepRe - curIm * stepIm;
        curIm = curRe * stepIm + curIm * stepRe;
        curRe = nextRe;
      }
    }
  }
}

/**
 * Magnitude spectrum of the most recent window of `samples`.
 * Uses a Hann window and the largest power-of-two length that fits.
 */
export function computeSpectrum(
  samples: Float32Array,
  sampleRate: number,
  options: { maxSize?: number } = {},
): Spectrum | null {
  if (!Number.isFinite(sampleRate) || sampleRate <= 0) return null;
  const maxSize = options.maxSize ?? 8192;
  let size = 1;
  while (size * 2 <= Math.min(samples.length, maxSize)) size *= 2;
  if (size < 512) return null;

  const re = new Float64Array(size);
  const im = new Float64Array(size);
  const start = samples.length - size;
  let windowSum = 0;
  for (let i = 0; i < size; i += 1) {
    const window = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (size - 1));
    windowSum += window;
    re[i] = samples[start + i]! * window;
  }

  fftInPlace(re, im);

  const half = size >> 1;
  const magnitudes = new Float64Array(half);
  const normalization = windowSum / 2 || 1;
  for (let bin = 0; bin < half; bin += 1) {
    magnitudes[bin] = Math.hypot(re[bin]!, im[bin]!) / normalization;
  }

  return { binHz: sampleRate / size, magnitudes, fftSize: size };
}

/**
 * Locate the first `count` partials of `fundamentalHz` in a spectrum.
 *
 * Each partial is searched within ±3% of `n × f0` (never less than two bins),
 * so a slightly inharmonic string still reports its own peak instead of a
 * neighbouring partial.
 */
export function findHarmonics(
  spectrum: Spectrum,
  fundamentalHz: number,
  count = 8,
): HarmonicPeak[] {
  if (!Number.isFinite(fundamentalHz) || fundamentalHz <= 0) return [];
  const lastBin = spectrum.magnitudes.length - 1;
  if (lastBin < 2) return [];

  const peaks: HarmonicPeak[] = [];
  for (let partial = 1; partial <= count; partial += 1) {
    const expectedHz = fundamentalHz * partial;
    if (expectedHz >= spectrum.binHz * lastBin) break;
    const centerBin = expectedHz / spectrum.binHz;
    const toleranceBins = Math.max(2, Math.round((expectedHz * 0.03) / spectrum.binHz));
    const from = Math.max(1, Math.round(centerBin) - toleranceBins);
    const to = Math.min(lastBin, Math.round(centerBin) + toleranceBins);

    let bestBin = -1;
    let bestMagnitude = -Infinity;
    for (let bin = from; bin <= to; bin += 1) {
      const magnitude = spectrum.magnitudes[bin]!;
      if (magnitude > bestMagnitude) {
        bestMagnitude = magnitude;
        bestBin = bin;
      }
    }
    if (bestBin < 0) continue;

    const left = spectrum.magnitudes[bestBin - 1] ?? bestMagnitude;
    const right = spectrum.magnitudes[bestBin + 1] ?? bestMagnitude;
    const curvature = left - 2 * bestMagnitude + right;
    const shift = curvature === 0 ? 0 : Math.max(-0.5, Math.min(0.5, (0.5 * (left - right)) / curvature));
    const peakHz = (bestBin + shift) * spectrum.binHz;

    peaks.push({
      partial,
      expectedHz,
      peakHz,
      magnitude: bestMagnitude,
      relativeDb: 0,
      cents: 1200 * Math.log2(peakHz / expectedHz),
    });
  }

  const reference = Math.max(...peaks.map((peak) => peak.magnitude), 1e-12);
  for (const peak of peaks) {
    peak.relativeDb = 20 * Math.log10(Math.max(peak.magnitude, 1e-12) / reference);
  }
  return peaks;
}

/**
 * Peak-hold accumulator for spectra collected inside one visual column interval.
 *
 * The accumulator owns its copied magnitude array. Subsequent frames update that
 * array in place, retaining the strongest value in every bin without allocating a
 * new FFT buffer for each frame. A change in FFT geometry starts a new bucket.
 */
export function mergeSpectrumMaximum(
  pending: Spectrum | null,
  incoming: Spectrum | null,
): Spectrum | null {
  if (incoming === null) return pending;

  if (
    pending === null ||
    pending.binHz !== incoming.binHz ||
    pending.fftSize !== incoming.fftSize ||
    pending.magnitudes.length !== incoming.magnitudes.length
  ) {
    return {
      binHz: incoming.binHz,
      fftSize: incoming.fftSize,
      magnitudes: incoming.magnitudes.slice(),
    };
  }

  for (let bin = 0; bin < incoming.magnitudes.length; bin += 1) {
    const value = incoming.magnitudes[bin]!;
    if (Number.isFinite(value) && value > pending.magnitudes[bin]!) {
      pending.magnitudes[bin] = value;
    }
  }
  return pending;
}

