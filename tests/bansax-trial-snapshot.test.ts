import { describe, expect, it } from 'vitest';
import {
  addBansaxTrial,
  bansaxSessionToCsv,
  createBansaxLabArchive,
  createBansaxSession,
  parseBansaxLabArchive,
  serializeBansaxLabArchive,
  updateBansaxSession,
  validateBansaxTrial,
  type BansaxTrial,
} from '../src/core/bansax-experiment';

function trial(id: string, frequencyHz: number, repeatIndex = 1): BansaxTrial {
  return {
    id,
    mode: 'low',
    factor: 'baseline',
    factorValue: '',
    repeatIndex,
    capturedAt: '2026-12-03T08:00:00.000Z',
    fundamentalHz: frequencyHz,
    yinHz: frequencyHz,
    mpmHz: frequencyHz,
    autocorrelationHz: frequencyHz,
    fftPeaks: [],
    captureProvenance: null,
    conditionsSnapshot: null,
    embouchureNotes: '',
  };
}

describe('Bansax per-trial conditions snapshots', () => {
  it('copies geometry, reed and environment when a trial is recorded', () => {
    let session = createBansaxSession({ id: 'snapshot', now: '2026-12-03T08:00:00.000Z' });
    session = updateBansaxSession(session, {
      geometry: {
        ...session.geometry,
        straightBodyLengthMm: 440,
        boreDiameterMm: 25.2,
        adapterBendDegrees: 32,
        jointStatus: 'sealed',
      },
      reed: {
        ...session.reed,
        makeModel: 'Tenor reed',
        strength: '2.5',
        moisture: 'soaked',
        soakMinutes: 8,
        mouthpiecePositionNotes: 'Посадка позначена рискою 6 мм',
      },
      environment: { temperatureC: 21.5, humidityPercent: 46 },
    });

    const recorded = addBansaxTrial(session, trial('low-1', 177.5), '2026-12-03T08:01:00.000Z');
    expect(recorded.trials[0]?.conditionsSnapshot).toEqual({
      schemaVersion: 1,
      geometry: {
        straightBodyLengthMm: 440,
        adapterCenterlineLengthMm: null,
        adapterBendDegrees: 32,
        mouthpieceInsertionDepthMm: null,
        boreDiameterMm: 25.2,
        wallThicknessMm: null,
        jointStatus: 'sealed',
        holeState: 'none',
        notes: '',
      },
      reed: {
        makeModel: 'Tenor reed',
        strength: '2.5',
        moisture: 'soaked',
        soakMinutes: 8,
        mouthpiecePositionNotes: 'Посадка позначена рискою 6 мм',
      },
      environment: { temperatureC: 21.5, humidityPercent: 46 },
    });
  });

  it('keeps earlier snapshots unchanged when session conditions are edited later', () => {
    let session = createBansaxSession({ id: 'history', now: '2026-12-03T08:00:00.000Z' });
    session = updateBansaxSession(session, {
      geometry: { ...session.geometry, straightBodyLengthMm: 440, boreDiameterMm: 25.2 },
      reed: { ...session.reed, makeModel: 'Tenor reed 2.5', moisture: 'soaked' },
      environment: { temperatureC: 21, humidityPercent: 45 },
    });
    const first = addBansaxTrial(session, trial('low-1', 177.5), '2026-12-03T08:01:00.000Z');

    const changed = updateBansaxSession(first, {
      geometry: { ...first.geometry, straightBodyLengthMm: 452, boreDiameterMm: 26 },
      reed: { ...first.reed, makeModel: 'Tenor reed 3', moisture: 'dry' },
      environment: { temperatureC: 24, humidityPercent: 38 },
    }, '2026-12-03T08:02:00.000Z');

    expect(changed.trials[0]?.conditionsSnapshot?.geometry.straightBodyLengthMm).toBe(440);
    expect(changed.trials[0]?.conditionsSnapshot?.geometry.boreDiameterMm).toBe(25.2);
    expect(changed.trials[0]?.conditionsSnapshot?.reed.makeModel).toBe('Tenor reed 2.5');
    expect(changed.trials[0]?.conditionsSnapshot?.environment.temperatureC).toBe(21);

    const second = addBansaxTrial(changed, trial('low-2', 179, 2), '2026-12-03T08:03:00.000Z');
    expect(second.trials[1]?.conditionsSnapshot?.geometry.straightBodyLengthMm).toBe(452);
    expect(second.trials[1]?.conditionsSnapshot?.geometry.boreDiameterMm).toBe(26);
    expect(second.trials[1]?.conditionsSnapshot?.reed.makeModel).toBe('Tenor reed 3');
    expect(second.trials[1]?.conditionsSnapshot?.environment.temperatureC).toBe(24);
  });

  it('preserves condition snapshots through JSON round-trip and exports them per CSV row', () => {
    let session = createBansaxSession({ id: 'export', now: '2026-12-03T08:00:00.000Z' });
    session = updateBansaxSession(session, {
      geometry: { ...session.geometry, straightBodyLengthMm: 440, boreDiameterMm: 25.2 },
      reed: { ...session.reed, makeModel: 'Tenor reed 2.5' },
      environment: { temperatureC: 22, humidityPercent: 50 },
    });
    const recorded = addBansaxTrial(session, trial('low-1', 177.5));
    const laterSession = updateBansaxSession(recorded, {
      geometry: { ...recorded.geometry, straightBodyLengthMm: 470 },
      environment: { temperatureC: 25, humidityPercent: 40 },
    });
    const archive = createBansaxLabArchive(laterSession);
    const restored = parseBansaxLabArchive(serializeBansaxLabArchive(archive));
    const snapshot = restored.sessions[0]?.trials[0]?.conditionsSnapshot;

    expect(snapshot?.geometry.straightBodyLengthMm).toBe(440);
    expect(snapshot?.environment.temperatureC).toBe(22);
    const csv = bansaxSessionToCsv(restored.sessions[0]!);
    const header = csv.split('\r\n')[0]!.split(';');
    expect(header).toContain('trial_conditions_snapshot_json');
    expect(csv).toContain('""temperatureC"":22');
    expect(csv).toContain('""straightBodyLengthMm"":440');
    expect(csv).toContain(';25;40;');
  });

  it('keeps pre-snapshot version-1 trials readable and marks their conditions unknown', () => {
    const session = createBansaxSession({ id: 'legacy', now: '2026-12-03T08:00:00.000Z' });
    const legacyTrial = { ...trial('low-1', 177.5) } as Record<string, unknown>;
    delete legacyTrial.conditionsSnapshot;
    const legacyArchive = {
      schemaVersion: 1,
      activeSessionId: session.id,
      sessions: [{ ...session, trials: [legacyTrial] }],
    };

    const restored = parseBansaxLabArchive(JSON.stringify(legacyArchive));
    expect(restored.sessions[0]?.trials[0]?.conditionsSnapshot).toBeNull();
    const csv = bansaxSessionToCsv(restored.sessions[0]!);
    const lines = csv.split('\r\n');
    const header = lines[0]!.split(';');
    const values = lines[1]!.split(';');
    expect(values[header.indexOf('trial_conditions_snapshot_json')]).toBe('');
  });

  it('rejects malformed condition snapshots rather than accepting invalid physical values', () => {
    const session = createBansaxSession({ id: 'invalid', now: '2026-12-03T08:00:00.000Z' });
    const invalid = {
      schemaVersion: 1,
      geometry: { ...session.geometry, boreDiameterMm: 0 },
      reed: session.reed,
      environment: session.environment,
    };
    expect(() => validateBansaxTrial({
      ...trial('low-1', 177.5),
      conditionsSnapshot: invalid,
    })).toThrow(/Внутрішній діаметр/u);
  });

  it('does not infer a historical snapshot from the current session for legacy data', () => {
    const session = createBansaxSession({ id: 'legacy-no-inference', now: '2026-12-03T08:00:00.000Z' });
    const legacyTrial = { ...trial('low-1', 177.5) } as Record<string, unknown>;
    delete legacyTrial.conditionsSnapshot;
    const restored = parseBansaxLabArchive(JSON.stringify({
      schemaVersion: 1,
      activeSessionId: session.id,
      sessions: [{
        ...session,
        geometry: { ...session.geometry, straightBodyLengthMm: 440 },
        trials: [legacyTrial],
      }],
    }));
    expect(restored.sessions[0]?.trials[0]?.conditionsSnapshot).toBeNull();
  });
});
