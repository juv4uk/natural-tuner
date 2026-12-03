import { describe, expect, it } from 'vitest';
import {
  VISUAL_SCENARIOS,
  harmonicRingState,
  holdRingArcPath,
  holdRingGeometry,
  holdRingState,
  scenarioSamples,
  vibratoEstimate,
  type PitchSample,
} from '../src/core/visual-modes';

/** Sample rate used by the app's measurement loop: one point per audio frame. */
const STEP_MS = 20;

function series(
  durationMs: number,
  centsAt: (tMs: number) => number,
  confidence = 1,
  stepMs = STEP_MS,
): PitchSample[] {
  const out: PitchSample[] = [];
  for (let t = 0; t <= durationMs; t += stepMs) {
    out.push({ tMs: t, centsOffTarget: centsAt(t), confidence });
  }
  return out;
}

describe('hold ring', () => {
  it('1. a perfectly stable tone fills the whole ring', () => {
    const state = holdRingState(series(3000, () => 0));
    expect(state.inTuneFraction).toBe(1);
    expect(state.arcDeg).toBe(360);
    expect(state.verdict).toBe('holding');
    expect(state.streakMs).toBeGreaterThan(2900);
  });

  it('2. a stable +5 cent offset still counts as holding, and the mean shows it', () => {
    const state = holdRingState(series(3000, () => 5));
    expect(state.verdict).toBe('holding');
    expect(state.meanCents).toBeCloseTo(5, 5);
  });

  it('3. a slow drift spends only part of the window inside the band', () => {
    // 0 -> 60 cents over three seconds: the first ~0.5 s is inside +/-10.
    const state = holdRingState(series(3000, (t) => (t / 3000) * 60));
    expect(state.inTuneFraction).toBeLessThan(0.35);
    // Mostly outside the band, so "off" is the honest verdict - not "wobbling".
    expect(state.verdict).toBe('off');
  });

  it('4. vibrato at 6 Hz / +/-25 cents mostly leaves the band', () => {
    const state = holdRingState(series(3000, (t) => 25 * Math.sin((2 * Math.PI * 6 * t) / 1000)));
    expect(state.inTuneFraction).toBeLessThan(0.5);
    expect(state.verdict).not.toBe('holding');
  });

  it('5. a glissando between two notes is not reported as a held note', () => {
    const state = holdRingState(series(3000, (t) => -50 + (t / 3000) * 100));
    expect(state.verdict).toBe('off');
  });

  it('6. an octave jump breaks the streak instead of counting as a held note', () => {
    const samples = [
      ...series(1500, () => 2),
      ...series(1500, () => 1200).map((s) => ({ ...s, tMs: s.tMs + 1520 })),
    ];
    const state = holdRingState(samples);
    expect(state.inTuneFraction).toBeLessThan(0.55);
    expect(state.streakMs).toBeLessThan(200);
  });

  it('7. a short note fills only the elapsed share of the full window', () => {
    const state = holdRingState(series(120, () => 3));
    expect(state.sampleCount).toBeGreaterThan(3);
    expect(state.inTuneFraction).toBeCloseTo(1, 8);
    expect(state.arcDeg).toBeCloseTo(360, 6);
    expect(state.streakMs).toBeCloseTo(120, 5);
    expect(state.verdict).toBe('warming');
  });

  it('is independent of detector sample rate for the same elapsed in-tune time', () => {
    const at20Hz = holdRingState(series(1500, () => 0, 1, 50), { nowMs: 1500 });
    const at50Hz = holdRingState(series(1500, () => 0, 1, 20), { nowMs: 1500 });

    expect(at20Hz.inTuneFraction).toBeCloseTo(1, 8);
    expect(at50Hz.inTuneFraction).toBeCloseTo(1, 8);
    expect(at20Hz.arcDeg).toBeCloseTo(at50Hz.arcDeg, 8);
  });

  it('does not count uncovered time in a gap longer than the allowed interval', () => {
    const samples: PitchSample[] = [
      { tMs: 0, centsOffTarget: 0 },
      { tMs: 20, centsOffTarget: 0 },
      { tMs: 400, centsOffTarget: 0 },
      { tMs: 420, centsOffTarget: 0 },
    ];
    const state = holdRingState(samples, { nowMs: 420 });

    // 20 ms + at most 250 ms after the second observation + 20 ms after recovery.
    expect(state.inTuneFraction).toBeCloseTo(290 / 420, 8);
    expect(state.streakMs).toBe(20);
    expect(state.bestStreakMs).toBe(270);
  });

  it('uses the configured now timestamp as the end of the rolling window', () => {
    const samples = series(500, () => 0);
    const state = holdRingState(samples, { nowMs: 500 });

    expect(state.inTuneFraction).toBeCloseTo(1, 8);
    expect(state.arcDeg).toBeCloseTo(360, 6);
    expect(state.verdict).toBe('warming');
  });

  it('does not award a full ring from a single timestamp with no elapsed interval', () => {
    const state = holdRingState([{ tMs: 0, centsOffTarget: 0 }], { nowMs: 0 });
    expect(state.inTuneFraction).toBe(0);
    expect(state.arcDeg).toBe(0);
    expect(state.streakMs).toBe(0);
    expect(state.verdict).toBe('warming');
  });

  it('8. a pause reports silence, not zero cents', () => {
    // A pause means no samples arrive; the caller says what "now" is.
    const state = holdRingState(series(1000, () => 0), { nowMs: 4000 });
    expect(state.verdict).toBe('silent');
    expect(state.streakMs).toBe(0);
  });

  it('10. a noisy, low-confidence run is not scored as a held note', () => {
    let seed = 7;
    const random = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    const samples = series(3000, () => (random() - 0.5) * 80);
    const state = holdRingState(samples);
    expect(state.inTuneFraction).toBeLessThan(0.5);
    expect(['wobbling', 'off']).toContain(state.verdict);
  });

  it('ignores samples the detector is not sure about', () => {
    const samples = series(3000, () => 0, 0.1);
    expect(holdRingState(samples).sampleCount).toBe(0);
    expect(holdRingState(samples).verdict).toBe('silent');
  });
});

describe('vibrato compass', () => {
  it('1. a pure tone has no vibrato and no drift', () => {
    const estimate = vibratoEstimate(series(3000, () => 0));
    expect(estimate.verdict).toBe('none');
    expect(estimate.depthCents).toBeLessThan(1);
    expect(estimate.rateHz).toBeNull();
  });

  it('2. a constant offset is not vibrato', () => {
    const estimate = vibratoEstimate(series(3000, () => 5));
    expect(estimate.verdict).toBe('none');
    expect(estimate.depthCents).toBeLessThan(1);
  });

  it('3. a slow one-way sag inside a narrow range is drift, not vibrato', () => {
    const estimate = vibratoEstimate(series(3000, (t) => (t / 1000) * 10));
    expect(estimate.verdict).toBe('drift');
    expect(estimate.driftCentsPerSec).toBeCloseTo(10, 0);
    expect(estimate.reliable).toBe(true);
  });

  it('5. a wide, fast one-way slide is a glide, not a drift', () => {
    const estimate = vibratoEstimate(series(1000, (t) => t / 10));
    expect(estimate.verdict).toBe('glide');
    // Centred averaging pulls the ends toward the mean, so the estimate reads low.
    expect(estimate.driftCentsPerSec).toBeGreaterThan(80);
    expect(estimate.driftCentsPerSec).toBeLessThan(110);
  });

  it('4. recovers rate and depth of a 6 Hz, +/-25 cent vibrato', () => {
    const estimate = vibratoEstimate(
      series(3000, (t) => 25 * Math.sin((2 * Math.PI * 6 * t) / 1000)),
    );
    expect(estimate.verdict).toBe('vibrato');
    expect(estimate.rateHz).toBeCloseTo(6, 0);
    expect(estimate.depthCents).toBeGreaterThan(18);
    expect(estimate.depthCents).toBeLessThan(32);
    expect(estimate.periodicity).toBeGreaterThan(0.5);
  });

  it('4b. recovers a slower, shallower vibrato (4.5 Hz, +/-12 cents)', () => {
    const estimate = vibratoEstimate(
      series(4000, (t) => 12 * Math.sin((2 * Math.PI * 4.5 * t) / 1000)),
    );
    expect(estimate.verdict).toBe('vibrato');
    expect(estimate.rateHz).toBeCloseTo(4.5, 0);
  });

  it('4c. a vibrato faster than the band is not called vibrato', () => {
    const estimate = vibratoEstimate(
      series(3000, (t) => 25 * Math.sin((2 * Math.PI * 14 * t) / 1000)),
    );
    expect(estimate.verdict).not.toBe('vibrato');
  });

  it('6. an octave jump is not mistaken for vibrato, and its numbers are not reported', () => {
    const samples = [
      ...series(2800, () => 0),
      ...series(200, () => 1200).map((s) => ({ ...s, tMs: s.tMs + 2820 })),
    ];
    const estimate = vibratoEstimate(samples);
    expect(estimate.verdict).toBe('jump');
    expect(estimate.reliable).toBe(false);
    // Without the segment cut this reported a 571-cent "vibrato" - nonsense a UI
    // would have printed as if the player had a huge wobble.
    expect(estimate.depthCents).toBe(0);
  });

  it('6c. a jump a second ago is history: the current note is simply steady', () => {
    const samples = [
      ...series(1500, () => 0),
      ...series(1500, () => 1200).map((s) => ({ ...s, tMs: s.tMs + 1520 })),
    ];
    expect(vibratoEstimate(samples).verdict).toBe('none');
  });

  it('6b. after a jump, vibrato is measured on the new note', () => {
    const samples = [
      ...series(1000, () => 0),
      ...series(2000, (t) => 1200 + 20 * Math.sin((2 * Math.PI * 6 * t) / 1000)).map((s) => ({
        ...s,
        tMs: s.tMs + 1020,
      })),
    ];
    const estimate = vibratoEstimate(samples);
    expect(estimate.verdict).toBe('vibrato');
    expect(estimate.rateHz).toBeCloseTo(6, 0);
  });

  it('7. too few samples for a period is silence, not a guess', () => {
    expect(vibratoEstimate(series(40, () => 0)).verdict).toBe('silent');
  });

  it('10. random jitter is unstable rather than periodic', () => {
    let seed = 11;
    const random = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    const estimate = vibratoEstimate(series(3000, () => (random() - 0.5) * 60));
    expect(estimate.verdict).not.toBe('vibrato');
  });
});

describe('harmonic ring', () => {
  it('9. a sine lights one spoke; a reed-like tone lights many', () => {
    const sine = harmonicRingState([1, 0, 0, 0, 0, 0]);
    expect(sine.centroidHarmonic).toBeCloseTo(1, 5);
    expect(sine.points.filter((p) => p.radius > 0)).toHaveLength(1);

    const reed = harmonicRingState([1, 0.8, 0.6, 0.45, 0.3, 0.2]);
    expect(reed.centroidHarmonic).toBeGreaterThan(2);
    expect(reed.points.filter((p) => p.radius > 0).length).toBeGreaterThan(4);
  });

  it('9b. harmonics are ignored below the floor ratio', () => {
    const state = harmonicRingState([1, 0.01, 0.02, 0.5]);
    expect(state.points[1].radius).toBe(0);
    expect(state.points[3].radius).toBeGreaterThan(0);
  });

  it('separates a timbre change from a pitch change', () => {
    // Same pitch series, different spectra: the hold ring cannot move, the harmonic
    // ring must. This is the distinction the mode exists for.
    const cents = series(3000, () => 0);
    const before = harmonicRingState([1, 0.6, 0.2, 0.05]);
    const after = harmonicRingState([1, 0.6, 0.2, 0.05], [1, 0.05, 0.05, 0.6]);
    expect(holdRingState(cents).verdict).toBe('holding');
    expect(after.timbreChanged).toBe(true);
    expect(after.distanceFromReference).toBeGreaterThan(0.15);
    expect(before.distanceFromReference).toBe(0);
  });

  it('reports no change when the spectrum is identical', () => {
    const spectrum = [1, 0.5, 0.25, 0.1];
    const state = harmonicRingState(spectrum, spectrum);
    expect(state.timbreChanged).toBe(false);
    expect(state.distanceFromReference).toBeCloseTo(0, 6);
  });

  it('survives an empty or silent spectrum without dividing by zero', () => {
    expect(harmonicRingState([]).centroidHarmonic).toBe(0);
    expect(harmonicRingState([0, 0, 0]).centroidHarmonic).toBe(0);
  });
});

describe('shared scenario contract (#253)', () => {
  const expected = [
    'stable-440',
    'stable-plus-5c',
    'slow-drift',
    'vibrato-shallow',
    'vibrato-wide',
    'glissando',
    'octave-jump',
    'transient-attack',
    'dropout',
    'harmonic-rich-stable-f0',
    'noisy-tracking',
  ];

  it('covers every agreed scenario id', () => {
    expect(VISUAL_SCENARIOS.map((s) => s.id).sort()).toEqual([...expected].sort());
  });

  it('stops emitting pitch samples when the canonical dropout begins', () => {
    const scenario = VISUAL_SCENARIOS.find((item) => item.id === 'dropout');
    expect(scenario).toBeDefined();
    expect(scenario!.durationMs).toBeGreaterThan(scenario!.dropoutAtMs!);
    const samples = scenarioSamples(scenario!);
    expect(samples.at(-1)!.tMs).toBeLessThan(scenario!.dropoutAtMs!);
    expect(holdRingState(samples, { nowMs: scenario!.dropoutAtMs! + 300 }).verdict).toBe('silent');
  });

  it('keeps harmonic-rich-stable-f0 at a constant pitch', () => {
    // The whole point of the scenario: if the pitch moved, it could not show that
    // a timbre change is not a tuning change.
    const scenario = VISUAL_SCENARIOS.find((s) => s.id === 'harmonic-rich-stable-f0');
    expect(scenario).toBeDefined();
    const cents = scenarioSamples(scenario!).map((s) => s.centsOffTarget);
    expect(Math.max(...cents) - Math.min(...cents)).toBeLessThan(0.001);
    expect(harmonicRingState(scenario!.harmonics).centroidHarmonic).toBeGreaterThan(2.5);
  });

  it('locks the documented verdicts so the table cannot drift silently', () => {
    const verdicts = Object.fromEntries(
      VISUAL_SCENARIOS.map((scenario) => {
        const samples = scenarioSamples(scenario);
        const last = samples[samples.length - 1].tMs;
        const hold = holdRingState(
          samples,
          scenario.dropoutAtMs === undefined ? {} : { nowMs: last + 3000 },
        );
        return [scenario.id, `${hold.verdict}/${vibratoEstimate(samples).verdict}`];
      }),
    );
    expect(verdicts).toEqual({
      'stable-440': 'holding/none',
      'stable-plus-5c': 'holding/none',
      'slow-drift': 'wobbling/drift',
      'vibrato-shallow': 'wobbling/vibrato',
      'vibrato-wide': 'off/vibrato',
      glissando: 'off/glide',
      'octave-jump': 'wobbling/none',
      'transient-attack': 'warming/none',
      dropout: 'silent/none',
      'harmonic-rich-stable-f0': 'holding/none',
      'noisy-tracking': 'off/unstable',
    });
  });
});

describe('hold ring geometry (integration-ready)', () => {
  const holding = holdRingState(series(3000, () => 0));
  const empty = holdRingState([]);

  it('draws a complete ring as two half circles', () => {
    // One arc from 0 to 360 has coincident ends and renders as nothing - the bug
    // this function exists to prevent.
    const path = holdRingArcPath(holding);
    expect(path.match(/A /g)).toHaveLength(2);
    expect(path.startsWith('M ')).toBe(true);
  });

  it('returns an empty path when nothing is in tune', () => {
    expect(holdRingArcPath(empty)).toBe('');
    expect(holdRingGeometry(empty).arc.endAngleDeg).toBe(0);
  });

  it('keeps the arc inside the dial and clear of the note markers', () => {
    const geometry = holdRingGeometry(holding);
    // Note markers occupy 135-153 in the app's 360x360 dial; the arc must not
    // cover them, and must stay inside the viewBox.
    expect(geometry.arc.radius).toBeLessThanOrEqual(153);
    expect(geometry.arc.radius + geometry.center.x).toBeLessThanOrEqual(360);
  });

  it('places the marker at 12 o clock for a full ring', () => {
    const marker = holdRingGeometry(holding).marker;
    expect(marker.x).toBeCloseTo(180, 1);
    expect(marker.y).toBeCloseTo(180 - 148, 1);
  });

  it('grows the inner streak ring with the current streak', () => {
    const short = holdRingGeometry(holdRingState(series(400, () => 0)));
    const long = holdRingGeometry(holding);
    expect(long.streak.strokeWidth).toBeGreaterThan(short.streak.strokeWidth);
    expect(long.streak.strokeWidth).toBeLessThanOrEqual(long.streak.radius * 0.5);
  });

  it('honours custom geometry so the shell can size it to the readout', () => {
    const custom = holdRingGeometry(holding, { radius: 131, streakRadius: 36, centerX: 180, centerY: 180 });
    expect(custom.arc.radius).toBe(131);
    expect(custom.streak.radius).toBe(36);
  });
});
