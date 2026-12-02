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
    captureProvenance: null,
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

  it('starts a separate summary group when the saved geometry, reed or environment changes', () => {
    let session = createBansaxSession({ now: '2026-12-02T18:00:00.000Z', id: 'conditions' });
    session = updateBansaxSession(session, {
      geometry: { ...session.geometry, straightBodyLengthMm: 440, boreDiameterMm: 25.2 },
      reed: { ...session.reed, makeModel: 'Тростина A' },
      environment: { temperatureC: 20, humidityPercent: 40 },
    }, '2026-12-02T18:01:00.000Z');
    session = addBansaxTrial(session, trial('low', 1, 177.5));

    session = updateBansaxSession(session, {
      geometry: { ...session.geometry, straightBodyLengthMm: 442 },
      reed: { ...session.reed, makeModel: 'Тростина B' },
      environment: { temperatureC: 22, humidityPercent: 45 },
    }, '2026-12-02T18:02:00.000Z');
    // Repeat numbering starts again because this is a different immutable condition set.
    session = addBansaxTrial(session, trial('low', 1, 181, { id: 'low-442-1' }));

    const summaries = summarizeBansaxTrials(session.trials);
    expect(summaries).toHaveLength(2);
    expect(summaries.map((entry) => entry.repeatCount)).toEqual([1, 1]);
    expect(summaries.map((entry) => entry.medianHz)).toEqual([177.5, 181]);
    expect(summaries.map((entry) => entry.conditionsSnapshot?.geometry.straightBodyLengthMm))
      .toEqual([440, 442]);
    expect(summaries.map((entry) => entry.conditionsSnapshot?.reed.makeModel))
      .toEqual(['Тростина A', 'Тростина B']);
    expect(summaries.map((entry) => entry.conditionsSnapshot?.environment.temperatureC))
      .toEqual([20, 22]);
  });

  it('keeps legacy unknown conditions separate from a known current snapshot', () => {
    const legacy = trial('low', 1, 177.5, { id: 'legacy-low-1', conditionsSnapshot: null });
    const session = createBansaxSession({ now: '2026-12-02T18:00:00.000Z', id: 'known' });
    const current = addBansaxTrial(session, trial('low', 1, 181)).trials[0]!;
    const summaries = summarizeBansaxTrials([legacy, current]);

    expect(summaries).toHaveLength(2);
    expect(summaries.find((entry) => entry.conditionsSnapshot === null)?.medianHz).toBe(177.5);
    expect(summaries.find((entry) => entry.conditionsSnapshot !== null)?.medianHz).toBe(181);
  });

  it('requires three usable frequencies, not just three saved rows, for completion', () => {
    let session = createBansaxSession({ now: '2026-12-02T18:00:00.000Z', id: 'evidence-count' });
    session = addBansaxTrial(session, trial('low', 1, 177.4, { id: 'evidence-low-1' }));
    session = addBansaxTrial(session, trial('low', 2, 177.5, { id: 'evidence-low-2' }));
    session = addBansaxTrial(session, trial('low', 3, 177.6, {
      id: 'evidence-low-3',
      fundamentalHz: null,
      mpmHz: null,
      autocorrelationHz: null,
      // One estimator alone is not a usable consensus frequency.
      yinHz: 177.6,
    }));

    const [summary] = summarizeBansaxTrials(session.trials);
    expect(summary?.repeatCount).toBe(3);
    expect(summary?.frequencyCount).toBe(2);
    expect(summary?.complete).toBe(false);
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

  it('round-trips microphone provenance and exports it as a CSV column', () => {
    const captureProvenance = {
      schemaVersion: 1 as const,
      audioContextSampleRateHz: 48_000,
      mediaTrackSampleRateHz: 48_000,
      analyserFftSize: 8_192,
      estimatorWindowSamples: 4_096,
      spectrumWindowSamples: 8_192,
      captureDurationMs: 2_401,
      frameIntervalMs: 120,
      totalFrameCount: 21,
      estimators: {
        yin: { status: 'stable' as const, frameCount: 20, spreadP95P05Cents: 4.2, octaveFlipDetected: false },
        mpm: { status: 'unstable' as const, frameCount: 18, spreadP95P05Cents: 1_199.5, octaveFlipDetected: true },
        autocorrelation: { status: 'stable' as const, frameCount: 19, spreadP95P05Cents: 6.1, octaveFlipDetected: false },
      },
      audioProcessing: {
        echoCancellationRequested: false,
        noiseSuppressionRequested: false,
        autoGainControlRequested: false,
        echoCancellationApplied: false,
        noiseSuppressionApplied: false,
        autoGainControlApplied: null,
      },
      measurementsEdited: false,
    };
    const session = createBansaxSession({ now: '2026-12-02T18:00:00.000Z', id: 'capture' });
    const saved = addBansaxTrial(session, trial('low', 1, 177.5, { captureProvenance }));
    const archive = createBansaxLabArchive(saved);
    const restored = parseBansaxLabArchive(serializeBansaxLabArchive(archive));
    const restoredProvenance = restored.sessions[0]!.trials[0]!.captureProvenance;
    expect(restoredProvenance).toEqual(captureProvenance);
    expect(restoredProvenance?.estimators.mpm.octaveFlipDetected).toBe(true);

    const csv = bansaxSessionToCsv(restored.sessions[0]!);
    expect(csv.split(String.fromCharCode(13, 10))[0]!.split(';')).toContain('capture_provenance_json');
    expect(csv).toContain('""audioContextSampleRateHz"":48000');
    expect(csv).toContain('""autoGainControlApplied"":null');
  });

  it('loads legacy trials without capture provenance as unknown rather than failing', () => {
    const session = createBansaxSession({ now: '2026-12-02T18:00:00.000Z', id: 'legacy' });
    const legacyTrial = { ...trial('low', 1, 177.5) } as Record<string, unknown>;
    delete legacyTrial.captureProvenance;
    const legacySession = { ...session, trials: [legacyTrial] };
    const legacyArchive = {
      schemaVersion: 1,
      activeSessionId: session.id,
      sessions: [legacySession],
    };

    const restored = parseBansaxLabArchive(JSON.stringify(legacyArchive));
    expect(restored.sessions[0]!.trials[0]!.captureProvenance).toBeNull();
  });

  it('rejects impossible capture provenance rather than treating it as measured metadata', () => {
    const session = createBansaxSession({ now: '2026-12-02T18:00:00.000Z', id: 'invalid-capture' });
    const invalid = {
      schemaVersion: 1,
      audioContextSampleRateHz: 48_000,
      mediaTrackSampleRateHz: null,
      analyserFftSize: 8_192,
      estimatorWindowSamples: 4_096,
      spectrumWindowSamples: 8_192,
      captureDurationMs: 2_400,
      frameIntervalMs: 120,
      totalFrameCount: 3,
      estimators: {
        yin: { status: 'stable', frameCount: 4, spreadP95P05Cents: 1, octaveFlipDetected: false },
        mpm: { status: 'stable', frameCount: 3, spreadP95P05Cents: 1, octaveFlipDetected: false },
        autocorrelation: { status: 'stable', frameCount: 3, spreadP95P05Cents: 1, octaveFlipDetected: false },
      },
      audioProcessing: {
        echoCancellationRequested: false,
        noiseSuppressionRequested: false,
        autoGainControlRequested: false,
        echoCancellationApplied: false,
        noiseSuppressionApplied: false,
        autoGainControlApplied: false,
      },
      measurementsEdited: false,
    };
    expect(() => addBansaxTrial(session, trial('low', 1, 177.5, {
      captureProvenance: invalid as never,
    }))).toThrow(/перевищувати загальну кількість/u);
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
