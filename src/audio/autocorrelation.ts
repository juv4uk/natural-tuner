export interface AutocorrelationEstimate {
  frequencyHz: number;
  periodicity: number;
  lagSamples: number;
}

export interface AutocorrelationOptions {
  minFrequencyHz?: number;
  maxFrequencyHz?: number;
  threshold?: number;
}

function downsampleByTwo(samples: Float32Array): Float64Array {
  const length = Math.floor(samples.length / 2);
  const downsampled = new Float64Array(length);
  for (let index = 0; index < length; index += 1) {
    downsampled[index] = (samples[index * 2]! + samples[index * 2 + 1]!) * 0.5;
  }
  return downsampled;
}

/**
 * Estimate the fundamental using normalized autocorrelation.
 *
 * The input is capped at 4096 samples and averaged down by 2 before the
 * lag search. The first strong local maximum is preferred to avoid selecting
 * a later period multiple (an octave/subharmonic error).
 */
export function detectPitchAutocorrelation(
  samples: Float32Array,
  sampleRate: number,
  options: AutocorrelationOptions = {},
): AutocorrelationEstimate | null {
  const minFrequencyHz = options.minFrequencyHz ?? 65;
  const maxFrequencyHz = options.maxFrequencyHz ?? 1000;
  const threshold = options.threshold ?? 0.65;

  if (
    !Number.isFinite(sampleRate) || sampleRate <= 0 ||
    !Number.isFinite(minFrequencyHz) || minFrequencyHz <= 0 ||
    !Number.isFinite(maxFrequencyHz) || maxFrequencyHz <= minFrequencyHz ||
    !Number.isFinite(threshold) || threshold < 0 || threshold > 1
  ) {
    return null;
  }

  const usableLength = Math.min(samples.length, 4096);
  if (usableLength < 256) return null;

  const window = samples.subarray(samples.length - usableLength);
  const decimated = downsampleByTwo(window);
  const effectiveSampleRate = sampleRate * 0.5;
  const mean = decimated.reduce((sum, value) => sum + value, 0) / decimated.length;
  let energy = 0;
  for (let index = 0; index < decimated.length; index += 1) {
    decimated[index] = decimated[index]! - mean;
    energy += decimated[index]! * decimated[index]!;
  }
  if (energy < 1e-10) return null;

  const minLag = Math.max(2, Math.floor(effectiveSampleRate / maxFrequencyHz));
  const maxLag = Math.min(
    Math.floor(effectiveSampleRate / minFrequencyHz),
    Math.floor(decimated.length / 2),
  );
  if (maxLag <= minLag + 2) return null;

  const correlations = new Float64Array(maxLag + 2);
  let maximum = -1;
  let maximumLag = -1;

  for (let lag = 2; lag <= maxLag; lag += 1) {
    let sum = 0;
    let leftEnergy = 0;
    let rightEnergy = 0;
    const limit = decimated.length - lag;

    for (let index = 0; index < limit; index += 1) {
      const left = decimated[index]!;
      const right = decimated[index + lag]!;
      sum += left * right;
      leftEnergy += left * left;
      rightEnergy += right * right;
    }

    const normalization = Math.sqrt(leftEnergy * rightEnergy);
    const correlation = normalization > 0 ? sum / normalization : 0;
    correlations[lag] = correlation;
    if (lag >= minLag && correlation > maximum) {
      maximum = correlation;
      maximumLag = lag;
    }
  }

  if (maximumLag < 0 || maximum < threshold) return null;

  // If an earlier strong peak exists below the allowed minimum lag, the
  // signal is likely above maxFrequencyHz and its later period multiple
  // would be a false in-range subharmonic.
  for (let lag = 3; lag < minLag; lag += 1) {
    const previous = correlations[lag - 1]!;
    const current = correlations[lag]!;
    const next = correlations[lag + 1]!;
    if (current >= threshold && current >= previous && current >= next) return null;
  }

  // Prefer the earliest strong local maximum to reduce period-multiple errors.
  const strongThreshold = Math.max(threshold, maximum * 0.96);
  let bestLag = maximumLag;
  for (let lag = minLag + 1; lag < maxLag; lag += 1) {
    const previous = correlations[lag - 1]!;
    const current = correlations[lag]!;
    const next = correlations[lag + 1]!;
    if (current >= strongThreshold && current >= previous && current >= next) {
      bestLag = lag;
      break;
    }
  }

  const previous = correlations[bestLag - 1]!;
  const current = correlations[bestLag]!;
  const next = correlations[bestLag + 1]!;
  const denominator = previous - 2 * current + next;
  const offset = Math.abs(denominator) > 1e-12
    ? Math.max(-0.5, Math.min(0.5, 0.5 * (previous - next) / denominator))
    : 0;
  const refinedLag = bestLag + offset;
  const frequencyHz = effectiveSampleRate / refinedLag;
  const periodicity = Math.max(0, Math.min(1, current));

  if (!Number.isFinite(frequencyHz) || frequencyHz < minFrequencyHz || frequencyHz > maxFrequencyHz) {
    return null;
  }

  return {
    frequencyHz,
    periodicity,
    lagSamples: refinedLag * 2,
  };
}
