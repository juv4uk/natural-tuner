export interface PitchEstimate {
  frequencyHz: number;
  periodicity: number;
  lag: number;
}

/**
 * YIN fundamental-frequency estimator.
 * Returns null when the frame is too quiet or no convincing periodicity is found.
 */
export function detectPitchYin(
  samples: Float32Array,
  sampleRate: number,
  options: { minFrequencyHz?: number; maxFrequencyHz?: number; threshold?: number } = {},
): PitchEstimate | null {
  const minFrequencyHz = options.minFrequencyHz ?? 65;
  const maxFrequencyHz = options.maxFrequencyHz ?? 1000;
  const threshold = options.threshold ?? 0.15;

  if (samples.length < 1024 || !Number.isFinite(sampleRate) || sampleRate <= 0) {
    return null;
  }

  let rms = 0;
  for (let i = 0; i < samples.length; i += 1) rms += samples[i] * samples[i];
  rms = Math.sqrt(rms / samples.length);
  if (rms < 0.008) return null;

  const halfLength = Math.floor(samples.length / 2);
  const minLag = Math.max(2, Math.floor(sampleRate / maxFrequencyHz));
  const maxLag = Math.min(halfLength - 1, Math.ceil(sampleRate / minFrequencyHz));
  if (maxLag <= minLag) return null;

  const difference = new Float64Array(maxLag + 1);
  difference[0] = 1;
  for (let lag = 1; lag <= maxLag; lag += 1) {
    let sum = 0;
    const limit = halfLength;
    for (let i = 0; i < limit; i += 1) {
      const delta = samples[i] - samples[i + lag];
      sum += delta * delta;
    }
    difference[lag] = sum;
  }

  const cumulative = new Float64Array(maxLag + 1);
  cumulative[0] = 1;
  let runningSum = 0;
  for (let lag = 1; lag <= maxLag; lag += 1) {
    runningSum += difference[lag];
    cumulative[lag] = runningSum === 0 ? 1 : (difference[lag] * lag) / runningSum;
  }

  let selectedLag = -1;
  for (let lag = minLag; lag <= maxLag; lag += 1) {
    if (cumulative[lag] < threshold) {
      while (lag + 1 <= maxLag && cumulative[lag + 1] < cumulative[lag]) lag += 1;
      selectedLag = lag;
      break;
    }
  }

  if (selectedLag < 0) {
    let best = threshold;
    for (let lag = minLag; lag <= maxLag; lag += 1) {
      if (cumulative[lag] < best) {
        best = cumulative[lag];
        selectedLag = lag;
      }
    }
    if (selectedLag < 0 || best > 0.35) return null;
  }

  const left = selectedLag > minLag ? cumulative[selectedLag - 1] : cumulative[selectedLag];
  const center = cumulative[selectedLag];
  const right = selectedLag < maxLag ? cumulative[selectedLag + 1] : center;
  const denominator = 2 * (2 * center - right - left);
  const shift = denominator === 0 ? 0 : (right - left) / denominator;
  const refinedLag = selectedLag + Math.max(-0.5, Math.min(0.5, shift));
  const frequencyHz = sampleRate / refinedLag;
  const periodicity = Math.max(0, Math.min(1, 1 - center));

  if (!Number.isFinite(frequencyHz) || frequencyHz < minFrequencyHz || frequencyHz > maxFrequencyHz) {
    return null;
  }
  return { frequencyHz, periodicity, lag: refinedLag };
}
