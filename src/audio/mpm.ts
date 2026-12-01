export interface MpmEstimate {
  frequencyHz: number;
  /** Height of the selected NSDF peak, 0..1. */
  clarity: number;
  lag: number;
}

/**
 * McLeod Pitch Method: normalized square difference function with peak picking.
 *
 * Used as an independent cross-check for YIN. A different family of estimator
 * makes a shared octave error or a noise-driven reading visible instead of
 * silently agreeing with itself.
 */
export function detectPitchMpm(
  samples: Float32Array,
  sampleRate: number,
  options: {
    minFrequencyHz?: number;
    maxFrequencyHz?: number;
    clarityThreshold?: number;
  } = {},
): MpmEstimate | null {
  const minFrequencyHz = options.minFrequencyHz ?? 65;
  const maxFrequencyHz = options.maxFrequencyHz ?? 1000;
  const clarityThreshold = options.clarityThreshold ?? 0.55;

  if (samples.length < 1024 || !Number.isFinite(sampleRate) || sampleRate <= 0) return null;

  let rms = 0;
  for (let i = 0; i < samples.length; i += 1) rms += samples[i]! * samples[i]!;
  rms = Math.sqrt(rms / samples.length);
  if (rms < 0.008) return null;

  const minLag = Math.max(2, Math.floor(sampleRate / maxFrequencyHz));
  const maxLag = Math.min(samples.length - 2, Math.ceil(sampleRate / minFrequencyHz));
  if (maxLag <= minLag + 2) return null;

  const nsdf = new Float64Array(maxLag + 1);
  for (let lag = 0; lag <= maxLag; lag += 1) {
    let correlation = 0;
    let energy = 0;
    const limit = samples.length - lag;
    for (let i = 0; i < limit; i += 1) {
      const current = samples[i]!;
      const shifted = samples[i + lag]!;
      correlation += current * shifted;
      energy += current * current + shifted * shifted;
    }
    nsdf[lag] = energy > 0 ? (2 * correlation) / energy : 0;
  }

  let globalPeak = 0;
  for (let lag = minLag; lag <= maxLag; lag += 1) {
    if (nsdf[lag]! > globalPeak) globalPeak = nsdf[lag]!;
  }
  if (globalPeak <= 0) return null;

  const cutOff = globalPeak * 0.9;
  let selectedLag = -1;
  for (let lag = minLag + 1; lag < maxLag; lag += 1) {
    const value = nsdf[lag]!;
    if (value <= 0) continue;
    if (value >= nsdf[lag - 1]! && value > nsdf[lag + 1]! && value >= cutOff) {
      selectedLag = lag;
      break;
    }
  }
  if (selectedLag < 0) return null;

  const left = nsdf[selectedLag - 1]!;
  const center = nsdf[selectedLag]!;
  const right = nsdf[selectedLag + 1] ?? center;
  const curvature = left - 2 * center + right;
  const shift = curvature === 0 ? 0 : Math.max(-0.5, Math.min(0.5, (0.5 * (left - right)) / curvature));
  const lag = selectedLag + shift;
  const frequencyHz = sampleRate / lag;
  const clarity = Math.max(0, Math.min(1, center));

  if (!Number.isFinite(frequencyHz) || frequencyHz < minFrequencyHz || frequencyHz > maxFrequencyHz) {
    return null;
  }
  if (clarity < clarityThreshold) return null;
  return { frequencyHz, clarity, lag };
}
