import { describe, expect, it } from 'vitest';
import {
  addBansaxTrial,
  bansaxSessionToCsv,
  createBansaxLabArchive,
  createBansaxSession,
  estimatorConsensusHz,
  estimatorSpreadCents,
  parseBansaxLabArchive,
  parseFftPeakList,
  removeBansaxTrial,
  removeBansaxSession,
  serializeBansaxLabArchive,
  summarizeBansaxTrials,
  trialFrequencyHz,
  updateBansaxSession,
  upsertBansaxSession,
  type BansaxTrial,
} from '../src/core/bansax-experiment';

function trial(
  mode: 'low' | 'middle' | 'high',
  repeatIndex: number,
  fundamentalHz: number,
  overrides: Partial<BansaxTrial> = {},
): BansaxTrial {
  return {
    id: `${mode}-${repeatIndex}`,
    mode,
    factor: 'baseline',
    factorValue: '',
    repeatIndex,
    capturedAt: '2026-12-02T18:00:00.000Z',
    fundamentalHz,
    yinHz: fundamentalHz,
    mpmHz: fundamentalHz,
    autocorrelationHz: fundamentalHz,
    fftPeaks: [],
    captureMetadata: null,
    embouchureNotes: '',
    ...overrides,
  };
}

describe('Bansax experiment protocol', () => {
  it('starts a new session with unverified measurements left blank', () => {
    const session = createBansaxSession({
      now: '2026-12-02T18:00:00.000Z',
      id: 'test-session',
    });
    expect(session.geometry.straightBodyLengthMm).toBeNull();
    expect(session.geometry.boreDiameterMm).toBeNull();
    expect(session.geometry.holeState).toBe('none');
    expect(session.environment.temperatureC).toBeNull();
    expect(session.trials).toEqual([]);
  });

  it('requires a real frequency estimate and rejects duplicate repeat indices', () => {
    const session = createBansaxSession({ now: '2026-12-02T18:00:00.000Z', id: 's1' });
    expect(() => addBansaxTrial(session, {
      ...trial('low', 1, 177.5),
      fundamentalHz: null,
      yinHz: null,
      mpmHz: null,
      autocorrelationHz: null,
    })).toThrow(/хоча б одна частота/u);

    const withFirst = addBansaxTrial(session, trial('low', 1, 177.5));
    expect(() => addBansaxTrial(withFirst, trial('low', 1, 178))).toThrow(/вже є/u);
    expect(addBansaxTrial(withFirst, trial('middle', 1, 480)).trials).toHaveLength(2);
  });

  it('summarizes three repeats without treating the three playing modes as harmonics', () => {
    const session = createBansaxSession({ now: '2026-12-02T18:00:00.000Z', id: 's1' });
    let next = session;
    for (const [index, value] of [177.4, 177.5, 177.8].entries()) {
      next = addBansaxTrial(next, trial('low', index + 1, value), '2026-12-02T18:01:00.000Z');
    }
    next = addBansaxTrial(next, trial('middle', 1, 480));
    next = addBansaxTrial(next, trial('high', 1, 705.5));

    const summaries = summarizeBansaxTrials(next.trials);
    const low = summaries.find((entry) => entry.mode === 'low')!;
    const middle = summaries.find((entry) => entry.mode === 'middle')!;
    const high = summaries.find((entry) => entry.mode === 'high')!;

    expect(low.repeatCount).toBe(3);
    expect(low.complete).toBe(true);
    expect(low.medianHz).toBeCloseTo(177.5, 6);
    expect(low.minHz).toBeCloseTo(177.4, 6);
    expect(low.maxHz).toBeCloseTo(177.8, 6);
    expect(low.sampleStdDevHz).not.toBeNull();
    expect(middle.complete).toBe(false);
    expect(high.complete).toBe(false);
    expect(middle.mode).not.toBe(high.mode);
  });

  it('keeps factor changes in separate comparison groups', () => {
    let session = createBansaxSession({ now: '2026-12-02T18:00:00.000Z', id: 's1' });
    session = addBansaxTrial(session, trial('low', 1, 177.5));
    session = addBansaxTrial(session, trial('low', 1, 181, {
      id: 'low-pressure-1',
      factor: 'air-pressure',
      factorValue: 'трохи сильніше',
    }));
    const summaries = summarizeBansaxTrials(session.trials);
    expect(summaries).toHaveLength(2);
    expect(summaries.map((entry) => entry.factor)).toEqual(['baseline', 'air-pressure']);
  });

  it('computes estimator consensus and the disagreement in cents', () => {
    const entry = {
      ...trial('low', 1, 177.5),
      yinHz: 177.5,
      mpmHz: 180,
      autocorrelationHz: 178,
    };
    expect(estimatorConsensusHz(entry)).toBe(178);
    expect(trialFrequencyHz(entry)).toBe(177.5);
    expect(estimatorSpreadCents(entry)).toBeCloseTo(1200 * Math.log2(180 / 177.5), 8);
  });

  it('does not call a single available reading a consensus', () => {
    const entry = trial('low', 1, 177.5, {
      fundamentalHz: null,
      yinHz: 177.5,
      mpmHz: null,
      autocorrelationHz: null,
    });
    expect(estimatorConsensusHz(entry)).toBeNull();
    expect(trialFrequencyHz(entry)).toBeNull();
    expect(estimatorSpreadCents(entry)).toBeNull();
  });

  it('rejects duplicate trial IDs in an imported session', () => {
    const session = createBansaxSession({ now: '2026-12-02T18:00:00.000Z', id: 's1' });
    const first = trial('low', 1, 177.5);
    const second = trial('middle', 1, 480, { id: first.id });
    const withTwo = {
      ...session,
      trials: [first, second],
    };
    expect(() => parseBansaxLabArchive(JSON.stringify(createBansaxLabArchive(withTwo as never))))
      .toThrow(/дублікати ID повторів/u);
  });

  it('parses FFT peaks with optional level values and rejects impossible peaks', () => {
    expect(parseFftPeakList('177.5:-18; 355:-25\n532.5')).toEqual([
      { frequencyHz: 177.5, levelDb: -18 },
      { frequencyHz: 355, levelDb: -25 },
      { frequencyHz: 532.5, levelDb: null },
    ]);
    expect(() => parseFftPeakList('0:-18')).toThrow(/межах/u);
    expect(() => parseFftPeakList(Array.from({ length: 33 }, () => '177:-10').join(';'))).toThrow(/32/u);
  });

  it('refuses to evict an older session when the archive reaches its limit', () => {
    const sessions = Array.from({ length: 50 }, (_, index) =>
      createBansaxSession({
        id: `session-${index}`,
        title: `Сесія ${index}`,
        now: '2026-12-02T18:00:00.000Z',
      }),
    );
    const archive = {
      schemaVersion: 1 as const,
      activeSessionId: 'session-49',
      sessions,
    };

    const updatedExisting = upsertBansaxSession(archive, {
      ...sessions[0]!,
      title: 'Оновлена перша сесія',
    });
    expect(updatedExisting.sessions).toHaveLength(50);
    expect(updatedExisting.sessions.find((entry) => entry.id === 'session-0')?.title)
      .toBe('Оновлена перша сесія');

    expect(() => upsertBansaxSession(
      archive,
      createBansaxSession({ id: 'session-new', now: '2026-12-02T18:01:00.000Z' }),
    )).toThrow(/Експортуй JSON перед створенням нової/u);
    expect(archive.sessions).toHaveLength(50);
  });

  it('deletes an explicitly selected session and keeps another active', () => {
    const first = createBansaxSession({ id: 'first', now: '2026-12-02T18:00:00.000Z' });
    const second = createBansaxSession({ id: 'second', now: '2026-12-02T18:01:00.000Z' });
    const archive = upsertBansaxSession(createBansaxLabArchive(first), second);
    const reduced = removeBansaxSession(archive, 'second');

    expect(reduced.sessions.map((session) => session.id)).toEqual(['first']);
    expect(reduced.activeSessionId).toBe('first');
  });

  it('refuses to remove the last session or an unknown session ID', () => {
    const archive = createBansaxLabArchive(createBansaxSession({
      id: 'only',
      now: '2026-12-02T18:00:00.000Z',
    }));
    expect(() => removeBansaxSession(archive, 'only')).toThrow(/останню сесію/u);
    expect(() => removeBansaxSession(archive, 'missing')).toThrow(/не знайдено/u);
  });

  it('round-trips a session archive and preserves CSV metadata', () => {
    let session = createBansaxSession({ now: '2026-12-02T18:00:00.000Z', id: 's1', title: 'Базовий тест' });
    session = updateBansaxSession(session, {
      geometry: { ...session.geometry, straightBodyLengthMm: 440, boreDiameterMm: 25.2 },
      reed: { ...session.reed, makeModel: 'Tenor reed', strength: '2.5', moisture: 'soaked', soakMinutes: 8 },
      environment: { temperatureC: 21, humidityPercent: 45 },
    }, '2026-12-02T18:01:00.000Z');
    session = addBansaxTrial(session, trial('low', 1, 177.5, {
      fftPeaks: [{ frequencyHz: 177.5, levelDb: -18 }, { frequencyHz: 355, levelDb: -27 }],
      embouchureNotes: 'стала позиція губ',
    }));
    const archive = createBansaxLabArchive(session);
    const restored = parseBansaxLabArchive(serializeBansaxLabArchive(archive));
    expect(restored.activeSessionId).toBe('s1');
    expect(restored.sessions[0]!.geometry.straightBodyLengthMm).toBe(440);
    expect(restored.sessions[0]!.trials[0]!.fftPeaks).toHaveLength(2);

    const csv = bansaxSessionToCsv(restored.sessions[0]!);
    expect(csv).toContain('Tenor reed');
    expect(csv).toContain('177.5:-18;355:-27');
    expect(csv).toContain('стала позиція губ');
    expect(csv).toContain('session_created_at');
    expect(csv).toContain('captured_at');
    expect(csv).toContain('estimator_median_hz');
    expect(csv).toContain('estimator_spread_cents');
    expect(csv.split('\r\n')[0]!.split(';')).toContain('estimator_median_hz');
    expect(csv).toContain('straight_body_mm');
    expect(csv.split('\r\n')[1]).toContain(';21;45;Tenor reed;');
  });

  it('round-trips microphone capture provenance in JSON and exports it to CSV', () => {
    const metadata = {
      analysisSampleRateHz: 48_000,
      inputSampleRateHz: 48_000,
      windowSizeSamples: 8_192,
      requestedDurationMs: 2_400,
      actualDurationMs: 2_410,
      totalFrameCount: 21,
      validFrameCount: 20,
      yinFrameCount: 20,
      mpmFrameCount: 19,
      autocorrelationFrameCount: 18,
      yinStability: {
        status: 'octave-flip',
        madCents: 600,
        percentileSpreadCents: 1_200,
        outlierFrameCount: 0,
        largestGapCents: 1_200,
      },
      mpmStability: {
        status: 'stable',
        madCents: 1.2,
        percentileSpreadCents: 4.8,
        outlierFrameCount: 0,
        largestGapCents: 2.1,
      },
      autocorrelationStability: {
        status: 'wide-spread',
        madCents: 47,
        percentileSpreadCents: 130,
        outlierFrameCount: 0,
        largestGapCents: 36,
      },
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
    } as const;
    const session = addBansaxTrial(
      createBansaxSession({ id: 'capture-provenance', now: '2026-12-02T18:00:00.000Z' }),
      trial('low', 1, 177.5, { captureMetadata: metadata }),
    );
    const archive = createBansaxLabArchive(session);
    const restored = parseBansaxLabArchive(serializeBansaxLabArchive(archive));
    expect(restored.sessions[0]!.trials[0]!.captureMetadata).toEqual(metadata);

    const csv = bansaxSessionToCsv(restored.sessions[0]!);
    expect(csv).toContain('capture_analysis_sample_rate_hz');
    expect(csv).toContain('capture_input_sample_rate_hz');
    expect(csv).toContain('capture_echo_cancellation');
    expect(csv).toContain('capture_yin_p05_p95_cents');
    expect(csv).toContain('capture_mpm_stability');
    expect(csv).toContain('capture_autocorrelation_outlier_frames');
    expect(csv).toContain('octave-flip');
    expect(csv).toContain('wide-spread');
    expect(csv).toContain(';false;false;false;');
  });

  it('loads capture provenance created before stability fields as unknown, not stable', () => {
    const oldCaptureMetadata = {
      analysisSampleRateHz: 48_000,
      inputSampleRateHz: null,
      windowSizeSamples: 8_192,
      requestedDurationMs: 2_400,
      actualDurationMs: 2_400,
      totalFrameCount: 20,
      validFrameCount: 19,
      yinFrameCount: 19,
      mpmFrameCount: 18,
      autocorrelationFrameCount: 18,
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
    };
    const session = addBansaxTrial(
      createBansaxSession({ id: 'legacy-stability', now: '2026-12-02T18:00:00.000Z' }),
      trial('low', 1, 177.5, { captureMetadata: oldCaptureMetadata as never }),
    );
    const restored = parseBansaxLabArchive(serializeBansaxLabArchive(createBansaxLabArchive(session)));
    const metadata = restored.sessions[0]!.trials[0]!.captureMetadata;

    expect(metadata?.yinStability).toBeNull();
    expect(metadata?.mpmStability).toBeNull();
    expect(metadata?.autocorrelationStability).toBeNull();
  });

  it('imports legacy trials without capture metadata as records with unknown provenance', () => {
    const session = addBansaxTrial(
      createBansaxSession({ id: 'legacy-capture', now: '2026-12-02T18:00:00.000Z' }),
      trial('low', 1, 177.5),
    );
    const archive = createBansaxLabArchive(session) as unknown as {
      schemaVersion: number;
      activeSessionId: string;
      sessions: Array<Record<string, unknown>>;
    };
    const legacySession = archive.sessions[0]!;
    const legacyTrials = legacySession.trials as Array<Record<string, unknown>>;
    delete legacyTrials[0]!.captureMetadata;

    const restored = parseBansaxLabArchive(JSON.stringify(archive));
    expect(restored.sessions[0]!.trials[0]!.captureMetadata).toBeNull();
  });

  it('rejects impossible capture metadata counts and non-boolean device settings', () => {
    const metadata = {
      analysisSampleRateHz: 48_000,
      inputSampleRateHz: null,
      windowSizeSamples: 8_192,
      requestedDurationMs: 2_400,
      actualDurationMs: 2_400,
      totalFrameCount: 20,
      validFrameCount: 21,
      yinFrameCount: 20,
      mpmFrameCount: 20,
      autocorrelationFrameCount: 20,
      echoCancellation: 'false',
      noiseSuppression: null,
      autoGainControl: null,
    };
    const session = createBansaxSession({ id: 'invalid-provenance', now: '2026-12-02T18:00:00.000Z' });
    expect(() => addBansaxTrial(
      session,
      trial('low', 1, 177.5, { captureMetadata: metadata as never }),
    )).toThrow();
  });

  it('exports user text as literal spreadsheet cells, without changing numeric negatives', () => {
    let session = createBansaxSession({
      now: '2026-12-02T18:00:00.000Z',
      id: 'csv-safety',
      title: '=1+1',
    });
    session = updateBansaxSession(session, {
      reed: { ...session.reed, makeModel: '@SUM(1,1)' },
      geometry: { ...session.geometry, notes: '\t=1+1; перевірка' },
      environment: { temperatureC: -5, humidityPercent: 45 },
      generalNotes: '+cmd| /C calc',
    });
    session = addBansaxTrial(session, trial('low', 1, 177.5, {
      factorValue: '-10 cents',
      embouchureNotes: '=HYPERLINK("https://example.invalid","відкрити")',
    }));

    const csv = bansaxSessionToCsv(session);
    expect(csv).toContain(";'=1+1;");
    expect(csv).toContain(";'@SUM(1,1);");
    expect(csv).toContain(";\"'=1+1; перевірка\";");
    expect(csv).toContain(";'+cmd| /C calc;");
    expect(csv).toContain(";'-10 cents;");
    expect(csv).toContain(";\"'=HYPERLINK(\"\"https://example.invalid\"\",\"\"відкрити\"\")\"");
    expect(csv).toContain(';-5;45;');
  });

  it('removes an experiment row without changing the session geometry', () => {
    const session = createBansaxSession({ now: '2026-12-02T18:00:00.000Z', id: 's1' });
    const withTrial = addBansaxTrial(session, trial('low', 1, 177.5));
    const reduced = removeBansaxTrial(withTrial, 'low-1', '2026-12-02T18:02:00.000Z');
    expect(reduced.trials).toHaveLength(0);
    expect(reduced.geometry).toEqual(session.geometry);
  });
});
