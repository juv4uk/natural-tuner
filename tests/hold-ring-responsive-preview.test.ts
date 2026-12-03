import { describe, expect, it } from 'vitest';
import {
  VISUAL_SCENARIOS,
  scenarioSamples,
  holdRingState,
  holdRingGeometry,
  holdRingArcPath,
} from '../src/core/visual-modes';

const READOUT_RADIUS = 72;
const ARC_RADIUS = 148;
const STREAK_RADIUS = 96;

function scenario(id: string) {
  const result = VISUAL_SCENARIOS.find((item) => item.id === id);
  if (!result) throw new Error('Missing canonical scenario: ' + id);
  return result;
}

describe('hold-ring responsive preview contract', () => {
  it('uses the merged canonical 11-scenario set', () => {
    expect(VISUAL_SCENARIOS).toHaveLength(11);
    expect(VISUAL_SCENARIOS.map((item) => item.id)).toContain('dropout');
  });

  it('keeps the central readout clear of the growing streak ring', () => {
    const samples = scenarioSamples(scenario('stable-440'));
    const state = holdRingState(samples, { nowMs: 3000, windowMs: 3000 });
    const geometry = holdRingGeometry(state, {
      radius: ARC_RADIUS,
      streakRadius: STREAK_RADIUS,
      centerX: 180,
      centerY: 180,
    });
    expect(geometry.streak.strokeWidth).toBeLessThanOrEqual(48);
    expect(geometry.streak.radius - geometry.streak.strokeWidth / 2).toBeGreaterThanOrEqual(READOUT_RADIUS);
    expect(geometry.arc.radius).toBeLessThanOrEqual(153);
  });

  it('draws a complete hold as two SVG half-arcs', () => {
    const state = holdRingState(scenarioSamples(scenario('stable-440')), { nowMs: 3000 });
    const path = holdRingArcPath(state, { radius: ARC_RADIUS, streakRadius: STREAK_RADIUS });
    expect(path.match(/ A /g)).toHaveLength(2);
    expect(path.startsWith('M ')).toBe(true);
  });

  it('keeps the short transient in warming instead of claiming a full history', () => {
    const samples = scenarioSamples(scenario('transient-attack'));
    const state = holdRingState(samples, { nowMs: 150, windowMs: 3000 });
    expect(state.inTuneFraction).toBe(1);
    expect(state.verdict).toBe('warming');
  });

  it('marks a genuine dropout as silent after the freshness gap', () => {
    const samples = scenarioSamples(scenario('dropout'));
    const state = holdRingState(samples, { nowMs: 1500, windowMs: 3000 });
    expect(state.verdict).toBe('silent');
    expect(samples.at(-1)!.tMs).toBeLessThan(1200);
  });

  it('uses time-weighted geometry instead of sample-count scaling', () => {
    const shallow = scenario('vibrato-shallow');
    const build = (stepMs: number) => {
      const out = [];
      for (let t = 0; t <= 3000; t += stepMs) {
        out.push({ tMs: t, centsOffTarget: shallow.centsAt(t) });
      }
      return out;
    };
    const at20Hz = holdRingState(build(50), { nowMs: 3000 });
    const at50Hz = holdRingState(build(20), { nowMs: 3000 });
    expect(at20Hz.inTuneFraction).toBeCloseTo(at50Hz.inTuneFraction, 2);
    expect(at20Hz.arcDeg).toBeCloseTo(at50Hz.arcDeg, 0);
  });
});
