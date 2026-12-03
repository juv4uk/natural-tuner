/**
 * Prints the behaviour of the alternative visual modes on the canonical test
 * scenarios agreed in issue #253. Fills the comparison table in
 * docs/ALT_VISUAL_MODES.md and checks the prototype against the tested core.
 *
 *   npx vite-node scripts/alt-modes-report.ts
 */
import {
  VISUAL_SCENARIOS,
  harmonicRingState,
  holdRingState,
  scenarioSamples,
  vibratoEstimate,
} from '../src/core/visual-modes';

const rows = VISUAL_SCENARIOS.map((scenario) => {
  const samples = scenarioSamples(scenario);
  const last = samples[samples.length - 1].tMs;
  const hold = holdRingState(
    samples,
    scenario.dropoutAtMs === undefined ? {} : { nowMs: last + 3000 },
  );
  const vibrato = vibratoEstimate(samples);
  const ring = harmonicRingState(scenario.harmonics);
  return {
    scenario: scenario.id,
    hold: `${hold.verdict} ${(hold.inTuneFraction * 100).toFixed(0)}%`,
    streak: `${(hold.streakMs / 1000).toFixed(1)} с`,
    vibrato: `${vibrato.verdict}${vibrato.rateHz ? ' ' + vibrato.rateHz.toFixed(1) + 'Гц' : ''}`,
    depth: vibrato.reliable ? `±${vibrato.depthCents.toFixed(0)}¢` : '—',
    drift: `${vibrato.driftCentsPerSec.toFixed(1)}¢/с`,
    centroid: ring.centroidHarmonic.toFixed(1),
  };
});

console.table(rows);
