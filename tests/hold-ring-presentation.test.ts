import { describe, expect, it } from 'vitest';
import { holdRingState, type HoldRingState, type HoldVerdict, type PitchSample } from '../src/core/visual-modes';
import { HOLD_RING_RADIUS, holdRingPresentation } from '../src/core/hold-ring-presentation';

function state(verdict: HoldVerdict, inTuneFraction: number): HoldRingState {
  return {
    inTuneFraction,
    arcDeg: inTuneFraction * 360,
    streakMs: 1200,
    bestStreakMs: 1800,
    sampleCount: 30,
    meanCents: 1.5,
    verdict,
  };
}

function transitionSamples(stepMs: number): PitchSample[] {
  const samples: PitchSample[] = [];
  for (let tMs = 0; tMs <= 3_000; tMs += stepMs) {
    samples.push({
      tMs,
      centsOffTarget: tMs < 1_500 ? 0 : 20,
      confidence: 1,
    });
  }
  return samples;
}

describe('holdRingPresentation', () => {
  it('keeps a 0¢ → +20¢ transition time-weighted at 20 Hz and 50 Hz', () => {
    const at20Hz = holdRingState(transitionSamples(50), {
      nowMs: 3_000, windowMs: 3_000, toleranceCents: 10, gapMs: 250,
    });
    const at50Hz = holdRingState(transitionSamples(20), {
      nowMs: 3_000, windowMs: 3_000, toleranceCents: 10, gapMs: 250,
    });

    expect(at20Hz.inTuneFraction).toBeCloseTo(0.5, 8);
    expect(at50Hz.inTuneFraction).toBeCloseTo(0.5, 8);
    expect(at20Hz.arcDeg).toBeCloseTo(180, 8);
    expect(at50Hz.arcDeg).toBeCloseTo(180, 8);
    expect(at20Hz.meanCents).toBeCloseTo(10, 8);
    expect(at50Hz.meanCents).toBeCloseTo(10, 8);
  });

  it('maps each mathematical verdict to explicit Ukrainian text', () => {
    const cases: Array<[HoldVerdict, string]> = [
      ['silent', 'Немає сигналу'],
      ['warming', 'Накопичуємо історію'],
      ['off', 'Поза допуском'],
      ['wobbling', 'Нестабільно'],
      ['holding', 'Тримається'],
    ];

    for (const [verdict, label] of cases) {
      expect(holdRingPresentation(state(verdict, 0.5)).statusText).toContain(label);
    }
  });

  it('converts the fraction into a clockwise SVG dash length', () => {
    const half = holdRingPresentation(state('wobbling', 0.5));
    expect(half.fraction).toBe(0.5);
    expect(half.percent).toBe(50);
    expect(half.circumference).toBeCloseTo(2 * Math.PI * HOLD_RING_RADIUS, 8);
    expect(half.dashArray).toBe(
      `${(Math.PI * HOLD_RING_RADIUS).toFixed(2)} ${(2 * Math.PI * HOLD_RING_RADIUS).toFixed(2)}`,
    );
  });

  it('handles empty and full arcs without negative or overlong values', () => {
    expect(holdRingPresentation(state('silent', 0)).percent).toBe(0);
    expect(holdRingPresentation(state('holding', 1)).percent).toBe(100);
    expect(holdRingPresentation(state('holding', 1)).fraction).toBe(1);
    expect(holdRingPresentation(state('off', -2)).fraction).toBe(0);
    expect(holdRingPresentation(state('off', 4)).fraction).toBe(1);
    expect(holdRingPresentation(state('off', Number.NaN)).fraction).toBe(0);
  });

  it('keeps a readable non-colour status and tolerance in the accessible label', () => {
    const view = holdRingPresentation(state('holding', 0.92), 7.5);
    expect(view.statusText).toBe('Тримається · 92% часу в допуску ±7.5¢');
    expect(view.accessibleLabel).toBe(`Кільце утримання: ${view.statusText}.`);
    expect(view.verdictClass).toBe('hold-ring--holding');
  });

  it('rejects invalid tolerance and radius settings', () => {
    expect(() => holdRingPresentation(state('holding', 1), 0)).toThrow(RangeError);
    expect(() => holdRingPresentation(state('holding', 1), Number.NaN)).toThrow(RangeError);
    expect(() => holdRingPresentation(state('holding', 1), 10, -1)).toThrow(RangeError);
  });
});
