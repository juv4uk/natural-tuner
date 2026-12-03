/**
 * Prints the behaviour of the alternative visual modes on the ten mandatory test
 * signals. Used to fill the comparison table in docs/ALT_VISUAL_MODES.md, and to
 * check that the prototype in experiments/alt-modes/ agrees with the tested core.
 *
 *   npx vite-node scripts/alt-modes-report.ts
 */
import {
  harmonicRingState,
  holdRingState,
  vibratoEstimate,
  type PitchSample,
} from '../src/core/visual-modes';

const STEP_MS = 20;

function series(durationMs: number, centsAt: (tMs: number) => number): PitchSample[] {
  const out: PitchSample[] = [];
  for (let t = 0; t <= durationMs; t += STEP_MS) out.push({ tMs: t, centsOffTarget: centsAt(t) });
  return out;
}

const scenarios: { name: string; samples: PitchSample[]; harmonics: number[] }[] = [
  { name: '1 синус 440', samples: series(3000, () => 0), harmonics: [1, 0, 0, 0, 0, 0, 0, 0] },
  { name: '2 стабільна +5¢', samples: series(3000, () => 5), harmonics: [1, 0.05, 0, 0, 0, 0, 0, 0] },
  { name: '3 дрейф 20¢/с', samples: series(3000, (t) => (t / 1000) * 20), harmonics: [1, 0.2, 0.1, 0, 0, 0, 0, 0] },
  { name: '4 вібрато 6 Гц ±25¢', samples: series(3000, (t) => 25 * Math.sin((2 * Math.PI * 6 * t) / 1000)), harmonics: [1, 0.3, 0.2, 0.1, 0, 0, 0, 0] },
  { name: '4б вібрато 4.5 Гц ±12¢', samples: series(4000, (t) => 12 * Math.sin((2 * Math.PI * 4.5 * t) / 1000)), harmonics: [1, 0.3, 0.2, 0.1, 0, 0, 0, 0] },
  { name: '5 глісандо', samples: series(3000, (t) => -50 + (t / 3000) * 100), harmonics: [1, 0.4, 0.2, 0.1, 0, 0, 0, 0] },
  { name: '6 стрибок на октаву', samples: series(3000, (t) => (t < 1500 ? 0 : 1200)), harmonics: [1, 0.4, 0.3, 0.2, 0.1, 0, 0, 0] },
  { name: '7 коротка атака 150 мс', samples: series(150, () => 0), harmonics: [1, 0.5, 0.3, 0.2, 0.1, 0.05, 0, 0] },
  { name: '8 пауза', samples: series(1000, () => 0), harmonics: [1, 0, 0, 0, 0, 0, 0, 0] },
  { name: '9 саксофонний тембр', samples: series(3000, () => 2), harmonics: [1, 0.85, 0.7, 0.55, 0.42, 0.3, 0.2, 0.14] },
  {
    name: '10 шум',
    samples: series(3000, (() => {
      let seed = 7;
      return () => {
        seed = (seed * 1103515245 + 12345) % 2147483648;
        return ((seed / 2147483648) - 0.5) * 70;
      };
    })()),
    harmonics: [1, 0.6, 0.4, 0.3, 0.2, 0.1, 0.1, 0.05],
  },
];

const rows = scenarios.map((scenario) => {
  const nowMs = scenario.name.startsWith('8')
    ? scenario.samples[scenario.samples.length - 1].tMs + 3000
    : undefined;
  const hold = holdRingState(scenario.samples, nowMs === undefined ? {} : { nowMs });
  const vibrato = vibratoEstimate(scenario.samples);
  const ring = harmonicRingState(scenario.harmonics);
  return {
    signal: scenario.name,
    hold: `${hold.verdict} ${(hold.inTuneFraction * 100).toFixed(0)}%`,
    streak: `${(hold.streakMs / 1000).toFixed(1)} с`,
    vibrato: `${vibrato.verdict}${vibrato.rateHz ? ' ' + vibrato.rateHz.toFixed(1) + 'Гц' : ''}`,
    depth: `±${vibrato.depthCents.toFixed(0)}¢`,
    drift: `${vibrato.driftCentsPerSec.toFixed(1)}¢/с`,
    centroid: ring.centroidHarmonic.toFixed(1),
  };
});

console.table(rows);
