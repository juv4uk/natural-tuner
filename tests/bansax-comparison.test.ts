import { describe, expect, it } from 'vitest';
import {
  addBansaxTrial,
  createBansaxSession,
  summarizeBansaxTrials,
  updateBansaxSession,
  type BansaxCaptureProvenance,
  type BansaxTrial,
} from '../src/core/bansax-experiment';
import { compareBansaxFactorGroups } from '../src/core/bansax-comparison';

function trial(
  id: string,
  mode: BansaxTrial['mode'],
  factor: BansaxTrial['factor'],
  factorValue: string,
  repeatIndex: number,
  frequencyHz: number | null,
): BansaxTrial {
  return {
    id,
    mode,
    factor,
    factorValue,
    repeatIndex,
    capturedAt: '2026-12-02T18:00:00.000Z',
    fundamentalHz: frequencyHz,
    yinHz: frequencyHz,
    mpmHz: frequencyHz,
    autocorrelationHz: frequencyHz,
    fftPeaks: [],
    embouchureNotes: '',
  };
}

function captureProvenance(
  measurementsEdited: boolean,
  statuses: [BansaxCaptureProvenance['estimators']['yin']['status'],
    BansaxCaptureProvenance['estimators']['mpm']['status'],
    BansaxCaptureProvenance['estimators']['autocorrelation']['status']],
): BansaxCaptureProvenance {
  const quality = (status: BansaxCaptureProvenance['estimators']['yin']['status']) => ({
    status,
    frameCount: status === 'insufficient' ? 2 : 8,
    spreadP95P05Cents: status === 'insufficient' ? null : 12,
    octaveFlipDetected: status === 'unstable',
  });
  return {
    schemaVersion: 1,
    audioContextSampleRateHz: 48_000,
    mediaTrackSampleRateHz: null,
    analyserFftSize: 2_048,
    estimatorWindowSamples: 1_024,
    spectrumWindowSamples: 2_048,
    captureDurationMs: 2_400,
    frameIntervalMs: 120,
    totalFrameCount: 20,
    estimators: {
      yin: quality(statuses[0]),
      mpm: quality(statuses[1]),
      autocorrelation: quality(statuses[2]),
    },
    audioProcessing: {
      echoCancellationRequested: false,
      noiseSuppressionRequested: false,
      autoGainControlRequested: false,
      echoCancellationApplied: null,
      noiseSuppressionApplied: null,
      autoGainControlApplied: null,
    },
    measurementsEdited,
  };
}

describe('comparison of Bansax factor groups', () => {
  it('compares medians only inside the same playing mode and reports Hz and cents', () => {
    let session = createBansaxSession({ id: 'compare', now: '2026-12-02T18:00:00.000Z' });
    for (const [index, hz] of [177.4, 177.5, 177.8].entries()) {
      session = addBansaxTrial(session, trial(`base-${index}`, 'low', 'baseline', '', index + 1, hz));
    }
    for (const [index, hz] of [180.9, 181, 181.1].entries()) {
      session = addBansaxTrial(session, trial(`pressure-${index}`, 'low', 'air-pressure', 'трохи сильніше', index + 1, hz));
    }
    session = addBansaxTrial(session, trial('middle-jaw', 'middle', 'jaw', 'розслаблена щелепа', 1, 482));

    const comparisons = compareBansaxFactorGroups(session.trials);
    expect(comparisons).toHaveLength(2);
    const pressure = comparisons.find((entry) => entry.factor === 'air-pressure')!;
    expect(pressure.mode).toBe('low');
    expect(pressure.baseline?.medianHz).toBeCloseTo(177.5, 8);
    expect(pressure.changed.medianHz).toBeCloseTo(181, 8);
    expect(pressure.deltaHz).toBeCloseTo(3.5, 8);
    expect(pressure.deltaCents).toBeCloseTo(1200 * Math.log2(181 / 177.5), 8);
    expect(pressure.status).toBe('ready');

    const jaw = comparisons.find((entry) => entry.factor === 'jaw')!;
    expect(jaw.mode).toBe('middle');
    expect(jaw.status).toBe('no-baseline');
    expect(jaw.deltaHz).toBeNull();
    expect(jaw.deltaCents).toBeNull();
  });

  it('keeps each changed factor value as a separate comparison', () => {
    const session = createBansaxSession({ id: 'values', now: '2026-12-02T18:00:00.000Z' });
    const withBaseline = addBansaxTrial(session, trial('base', 'low', 'baseline', '', 1, 177.5));
    const withFirst = addBansaxTrial(withBaseline, trial('pressure-a', 'low', 'air-pressure', 'легкий', 1, 178));
    const withSecond = addBansaxTrial(withFirst, trial('pressure-b', 'low', 'air-pressure', 'сильний', 1, 180));

    const comparisons = compareBansaxFactorGroups(withSecond.trials);
    expect(comparisons.map((entry) => entry.factorValue)).toEqual(['легкий', 'сильний']);
    expect(comparisons.map((entry) => entry.deltaHz)).toEqual([0.5, 2.5]);
  });

  it('marks groups incomplete until both the reference and changed group reach three repeats', () => {
    let session = createBansaxSession({ id: 'partial', now: '2026-12-02T18:00:00.000Z' });
    session = addBansaxTrial(session, trial('base-1', 'low', 'baseline', '', 1, 177.5));
    session = addBansaxTrial(session, trial('base-2', 'low', 'baseline', '', 2, 177.6));
    session = addBansaxTrial(session, trial('pressure-1', 'low', 'air-pressure', 'сильніше', 1, 180));

    const [comparison] = compareBansaxFactorGroups(session.trials);
    expect(comparison?.status).toBe('incomplete');
    expect(comparison?.baseline?.repeatCount).toBe(2);
    expect(comparison?.changed.repeatCount).toBe(1);
    expect(comparison?.deltaCents).not.toBeNull();
  });

  it('does not choose between multiple baseline groups', () => {
    let session = createBansaxSession({ id: 'ambiguous', now: '2026-12-02T18:00:00.000Z' });
    session = addBansaxTrial(session, trial('base-a', 'low', 'baseline', 'контроль А', 1, 177.5));
    session = addBansaxTrial(session, trial('base-b', 'low', 'baseline', 'контроль Б', 1, 178));
    session = addBansaxTrial(session, trial('pressure', 'low', 'air-pressure', 'сильніше', 1, 180));

    const [comparison] = compareBansaxFactorGroups(session.trials);
    expect(comparison?.status).toBe('ambiguous-baseline');
    expect(comparison?.baselineCandidateCount).toBe(2);
    expect(comparison?.baseline).toBeNull();
    expect(comparison?.deltaHz).toBeNull();
  });

  it('does not compare changed repeats against a baseline recorded under different physical conditions', () => {
    let session = createBansaxSession({ id: 'different-conditions', now: '2026-12-02T18:00:00.000Z' });
    session = updateBansaxSession(session, {
      geometry: { ...session.geometry, straightBodyLengthMm: 440 },
    });
    session = addBansaxTrial(session, trial('base-440', 'low', 'baseline', '', 1, 177.5));

    session = updateBansaxSession(session, {
      geometry: { ...session.geometry, straightBodyLengthMm: 452 },
    });
    session = addBansaxTrial(session, trial('pressure-452', 'low', 'air-pressure', 'сильніше', 1, 181));

    const [comparison] = compareBansaxFactorGroups(session.trials);
    expect(comparison?.status).toBe('no-baseline');
    expect(comparison?.baselineCandidateCount).toBe(0);
    expect(comparison?.baseline).toBeNull();
    expect(comparison?.deltaHz).toBeNull();
    expect(comparison?.deltaCents).toBeNull();
  });

  it('does not assume two legacy groups without condition snapshots are comparable', () => {
    const baseline = trial('legacy-base', 'low', 'baseline', '', 1, 177.5);
    const changed = trial('legacy-pressure', 'low', 'air-pressure', 'сильніше', 1, 181);
    baseline.captureProvenance = null;
    changed.captureProvenance = null;
    baseline.conditionsSnapshot = null;
    changed.conditionsSnapshot = null;

    const [comparison] = compareBansaxFactorGroups([baseline, changed]);
    expect(comparison?.status).toBe('no-baseline');
    expect(comparison?.baselineCandidateCount).toBe(0);
    expect(comparison?.baseline).toBeNull();
    expect(comparison?.deltaHz).toBeNull();
    expect(comparison?.deltaCents).toBeNull();
  });

  it('does not invent a pitch when a group has only one estimator reading', () => {
    let session = createBansaxSession({ id: 'no-frequency', now: '2026-12-02T18:00:00.000Z' });
    session = addBansaxTrial(session, trial('base', 'low', 'baseline', '', 1, 177.5));
    session = addBansaxTrial(session, {
      ...trial('changed', 'low', 'air-pressure', 'сильніше', 1, null),
      yinHz: 180,
      mpmHz: null,
      autocorrelationHz: null,
    });

    const [comparison] = compareBansaxFactorGroups(session.trials);
    expect(comparison?.status).toBe('no-frequency');
    expect(comparison?.deltaHz).toBeNull();
    expect(comparison?.deltaCents).toBeNull();
  });

  it('preserves microphone provenance, edit flags, estimator status and condition snapshot coverage', () => {
    let session = createBansaxSession({ id: 'evidence', now: '2026-12-02T18:00:00.000Z' });
    session = addBansaxTrial(session, trial('manual-or-legacy', 'low', 'baseline', '', 1, 177.4));
    session = addBansaxTrial(session, {
      ...trial('mic-clean', 'low', 'baseline', '', 2, 177.5),
      captureProvenance: captureProvenance(false, ['stable', 'stable', 'insufficient']),
      conditionsSnapshot: {
        schemaVersion: 1,
        geometry: session.geometry,
        reed: session.reed,
        environment: session.environment,
      },
    });
    session = addBansaxTrial(session, {
      ...trial('mic-edited', 'low', 'baseline', '', 3, 177.8),
      captureProvenance: captureProvenance(true, ['unstable', 'insufficient', 'stable']),
    });

    const [summary] = summarizeBansaxTrials(session.trials);
    expect(summary?.frequencyCount).toBe(3);
    expect(summary?.evidence).toEqual({
      frequencyCount: 3,
      microphoneCaptureCount: 2,
      microphoneCaptureUneditedCount: 1,
      microphoneCaptureEditedCount: 1,
      captureWithoutProvenanceCount: 1,
      conditionsSnapshotCount: 3,
      conditionsSnapshotMissingCount: 0,
      estimatorStatus: {
        yin: { stable: 1, unstable: 1, insufficient: 0 },
        mpm: { stable: 1, unstable: 0, insufficient: 1 },
        autocorrelation: { stable: 1, unstable: 0, insufficient: 1 },
      },
    });
  });

  it('keeps a three-record group incomplete when fewer than three repeats have a usable frequency', () => {
    let session = createBansaxSession({ id: 'frequency-coverage', now: '2026-12-02T18:00:00.000Z' });
    for (const mode of ['low'] as const) {
      session = addBansaxTrial(session, trial('base-1', mode, 'baseline', '', 1, 177.4));
      session = addBansaxTrial(session, trial('base-2', mode, 'baseline', '', 2, 177.5));
      const baseWithoutConsensus = trial('base-3-no-frequency', mode, 'baseline', '', 3, null);
      baseWithoutConsensus.yinHz = 177.6;
      session = addBansaxTrial(session, baseWithoutConsensus);
      session = addBansaxTrial(session, trial('changed-1', mode, 'air-pressure', 'сильніше', 1, 180.9));
      session = addBansaxTrial(session, trial('changed-2', mode, 'air-pressure', 'сильніше', 2, 181));
      const changedWithoutConsensus = trial('changed-3-no-frequency', mode, 'air-pressure', 'сильніше', 3, null);
      changedWithoutConsensus.yinHz = 181.2;
      session = addBansaxTrial(session, changedWithoutConsensus);
    }

    const [comparison] = compareBansaxFactorGroups(session.trials);
    expect(comparison?.baseline?.repeatCount).toBe(3);
    expect(comparison?.baseline?.frequencyCount).toBe(2);
    expect(comparison?.changed.repeatCount).toBe(3);
    expect(comparison?.changed.frequencyCount).toBe(2);
    expect(comparison?.status).toBe('incomplete');
    expect(comparison?.deltaHz).not.toBeNull();
  });

  it('reports a negative change when the measured mode becomes lower', () => {
    let session = createBansaxSession({ id: 'lower', now: '2026-12-02T18:00:00.000Z' });
    session = addBansaxTrial(session, trial('base', 'high', 'baseline', '', 1, 705.5));
    session = addBansaxTrial(session, trial('jaw', 'high', 'jaw', 'мʼякше', 1, 700));

    const [comparison] = compareBansaxFactorGroups(session.trials);
    expect(comparison?.deltaHz).toBeCloseTo(-5.5, 8);
    expect(comparison?.deltaCents).toBeLessThan(0);
  });
});
