/** Rough cost of the three modes per frame, for the mobile budget in the doc. */
import { harmonicRingState, holdRingState, vibratoEstimate, type PitchSample } from '../src/core/visual-modes';

const samples: PitchSample[] = [];
for (let t = 0; t <= 3000; t += 20) samples.push({ tMs: t, centsOffTarget: 20 * Math.sin(t / 90) });

function time(label: string, runs: number, fn: () => void) {
  const start = performance.now();
  for (let i = 0; i < runs; i += 1) fn();
  const total = performance.now() - start;
  console.log(`${label}: ${(total / runs).toFixed(3)} мс на виклик (${runs} прогонів, ${samples.length} точок)`);
}

time('holdRingState   ', 2000, () => holdRingState(samples, { nowMs: 3000 }));
time('vibratoEstimate ', 2000, () => vibratoEstimate(samples));
time('harmonicRing    ', 2000, () => harmonicRingState([1, 0.8, 0.6, 0.4, 0.3, 0.2, 0.1, 0.05]));
