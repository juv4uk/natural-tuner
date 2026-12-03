/**
 * Behaviour of the three circular oscillogram modes on the canonical test scenarios
 * agreed in issue #253, so the comparison in `docs/VISUAL_MODES_COMPARISON.md` can hold
 * numbers instead of adjectives.
 *
 *   npx vite-node scripts/circular-oscillogram-report.ts
 */
import { VISUAL_SCENARIOS, type VisualScenario } from '../src/core/visual-modes';
import {
  type Point,
  type Sample,
  phaseLockedWaveform,
  phasePortrait,
  polarWaveform,
  quarterPeriodDelay,
  radiusSpread,
  traceDistance,
} from '../src/prototypes/circular-waveform';

const RATE = 48_000;
const CARRIER_HZ = 440;
const WINDOW_SECONDS = 0.02;
const WINDOW = Math.round(RATE * WINDOW_SECONDS);

/** Audio for a scenario: the same cents curve and harmonics the other modes use. */
function audio(scenario: VisualScenario, fromMs: number, count: number): Sample[] {
  const out: Sample[] = [];
  for (let index = 0; index < count; index += 1) {
    const tMs = fromMs + (index / RATE) * 1000;
    const cents = scenario.centsAt(tMs);
    const frequency = CARRIER_HZ * 2 ** (cents / 1200);
    // Absolute time, not window-relative: with a local clock both windows start at the
    // same phase and every picture looks stationary, which would flatter all three modes.
    const t = tMs / 1000;
    let value = 0;
    scenario.harmonics.forEach((amplitude, order) => {
      value += amplitude * Math.sin(2 * Math.PI * frequency * (order + 1) * t);
    });
    const norm = scenario.harmonics.reduce((a, b) => a + b, 0) || 1;
    out.push({ t, value: value / norm });
  }
  return out;
}

function trace(
  mode: 'polar' | 'locked' | 'portrait',
  samples: Sample[],
  fundamental: number,
): Point[] {
  if (mode === 'polar') return polarWaveform(samples);
  if (mode === 'locked') return phaseLockedWaveform(samples, fundamental);
  return phasePortrait(samples, quarterPeriodDelay(fundamental, RATE));
}

const rows = VISUAL_SCENARIOS.map((scenario) => {
  // Two windows far enough apart that a real change has time to happen: 10 % and 70 % of
  // the scenario. Two adjacent windows would show almost nothing and flatter every mode.
  const early = Math.round(scenario.durationMs * 0.1);
  const late = Math.round(scenario.durationMs * 0.7);
  const first = audio(scenario, early, WINDOW);
  const second = audio(scenario, late, WINDOW);
  // The lock frequency is what the detector would report, not a constant: a steady note
  // five cents sharp is steady, and a display locked to 440 would wrongly call it drift.
  const fundamentalEarly = CARRIER_HZ * 2 ** (scenario.centsAt(early) / 1200);
  const fundamentalLate = CARRIER_HZ * 2 ** (scenario.centsAt(late) / 1200);
  const row: Record<string, string> = { scenario: scenario.id };
  for (const mode of ['polar', 'locked', 'portrait'] as const) {
    const a = trace(mode, first, fundamentalEarly);
    const b = trace(mode, second, fundamentalLate);
    row[`${mode} рух`] = traceDistance(a, b, 4).toFixed(3);
    row[`${mode} розкид`] = radiusSpread(a).toFixed(3);
  }
  return row;
});

console.table(rows);
