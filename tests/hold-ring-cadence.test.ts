import { describe, expect, it } from 'vitest';
import { holdRingState, type PitchSample } from '../src/core/visual-modes';

const WINDOW_MS = 3_000;
const TRANSITION_AT_MS = 1_507;
const TOLERANCE_CENTS = 10;

function steppedPitch(rateHz: 20 | 50): PitchSample[] {
  const intervalMs = 1_000 / rateHz;
  const samples: PitchSample[] = [];

  for (let tMs = 0; tMs <= WINDOW_MS; tMs += intervalMs) {
    samples.push({
      tMs,
      centsOffTarget: tMs < TRANSITION_AT_MS ? 0 : 20,
      confidence: 1,
    });
  }

  return samples;
}

describe('hold ring cadence invariance', () => {
  it('keeps a 0¢ → +20¢ transition comparable at 20 Hz and 50 Hz', () => {
    const at20Hz = holdRingState(steppedPitch(20), {
      nowMs: WINDOW_MS,
      windowMs: WINDOW_MS,
      gapMs: 250,
      toleranceCents: TOLERANCE_CENTS,
    });
    const at50Hz = holdRingState(steppedPitch(50), {
      nowMs: WINDOW_MS,
      windowMs: WINDOW_MS,
      gapMs: 250,
      toleranceCents: TOLERANCE_CENTS,
    });

    expect(at20Hz.verdict).toBe('wobbling');
    expect(at50Hz.verdict).toBe('wobbling');
    expect(Math.abs(at20Hz.inTuneFraction - at50Hz.inTuneFraction)).toBeLessThan(0.02);
    expect(Math.abs(at20Hz.meanCents - at50Hz.meanCents)).toBeLessThan(0.5);
    expect(Math.abs(at20Hz.arcDeg - at50Hz.arcDeg)).toBeLessThan(7.2);
  });
});
