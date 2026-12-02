import { describe, expect, it } from 'vitest';
import { buildProfile } from '../src/core/scale';
import { buildDrone, droneCompanionFromValue } from '../src/core/drone';
import { ragaProfiles } from '../src/data/ragas';
import { profileDefinitions } from '../src/data/profiles';

const yaman = () => buildProfile(ragaProfiles.find((item) => item.id === 'raga-yaman-5lim')!, 432);
const cMajor = () => buildProfile(profileDefinitions.find((item) => item.id === 'c-major-5-limit')!, 432);

describe('drone for tuning by ear', () => {
  it('maps selector values to supported drone companions with a safe Pa fallback', () => {
    expect(droneCompanionFromValue('pa')).toBe('pa');
    expect(droneCompanionFromValue('ma')).toBe('ma');
    expect(droneCompanionFromValue('none')).toBe('none');
    expect(droneCompanionFromValue('invalid')).toBe('pa');
    expect(droneCompanionFromValue('')).toBe('pa');
  });

  it('sounds Sa at the profile base note', () => {
    const drone = buildDrone(yaman());
    expect(drone[0]).toEqual({ role: 'sa', frequencyHz: yaman().tonicFrequencyHz });
  });

  it('places Pa a pure 3/2 above Sa, not a tempered fifth', () => {
    const drone = buildDrone(yaman());
    const [sa, pa] = drone;
    expect(pa!.role).toBe('pa');
    expect(pa!.frequencyHz / sa!.frequencyHz).toBeCloseTo(3 / 2, 12);
    // A tempered fifth would be 700 cents; this is 701.955.
    expect(1200 * Math.log2(pa!.frequencyHz / sa!.frequencyHz)).toBeCloseTo(701.955, 3);
  });

  it('offers Ma at 4/3 for ragas where Pa is weak', () => {
    const drone = buildDrone(yaman(), { companion: 'ma' });
    expect(drone[1]!.role).toBe('ma');
    expect(drone[1]!.frequencyHz / drone[0]!.frequencyHz).toBeCloseTo(4 / 3, 12);
  });

  it('can sound Sa alone', () => {
    expect(buildDrone(yaman(), { companion: 'none' })).toHaveLength(1);
  });

  it('adds the upper Sa an octave above on request', () => {
    const drone = buildDrone(yaman(), { upperSa: true });
    expect(drone.map((tone) => tone.role)).toEqual(['sa', 'pa', 'sa-upper']);
    expect(drone[2]!.frequencyHz / drone[0]!.frequencyHz).toBeCloseTo(2, 12);
  });

  it('follows the profile own degree when it carries the same ratio', () => {
    // Yaman declares Pa as 3/2, so the drone must take that note rather than
    // recompute it - if a profile ever places Pa differently, the drone follows.
    const profile = yaman();
    const pa = profile.notes.find((note) => note.ratio.numerator === 3 && note.ratio.denominator === 2)!;
    expect(buildDrone(profile)[1]!.frequencyHz).toBeCloseTo(pa.frequencyHz, 12);
  });

  it('falls back to the ratio when the profile has no such degree', () => {
    const profile = cMajor();
    const drone = buildDrone(profile);
    expect(drone[1]!.frequencyHz).toBeCloseTo(profile.tonicFrequencyHz * (3 / 2), 12);
  });

  it('shifts the whole drone by octaves without changing the intervals', () => {
    const plain = buildDrone(yaman());
    const lower = buildDrone(yaman(), { octaveShift: -1 });
    expect(lower[0]!.frequencyHz * 2).toBeCloseTo(plain[0]!.frequencyHz, 9);
    expect(lower[1]!.frequencyHz / lower[0]!.frequencyHz).toBeCloseTo(3 / 2, 12);
  });

  it('refuses a profile without a usable base frequency', () => {
    const broken = { ...yaman(), tonicFrequencyHz: Number.NaN };
    expect(() => buildDrone(broken)).toThrow(RangeError);
  });

  it('works for every built-in profile, including the C-based ones', () => {
    for (const definition of profileDefinitions) {
      const drone = buildDrone(buildProfile(definition, 432));
      expect(drone.length, definition.id).toBeGreaterThanOrEqual(2);
      expect(drone.every((tone) => Number.isFinite(tone.frequencyHz) && tone.frequencyHz > 0)).toBe(true);
    }
  });
});
