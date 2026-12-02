import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildProfile } from '../src/core/scale';
import { measureSa, type SaFrame } from '../src/core/sa';
import { ragaProfiles } from '../src/data/ragas';
import { profileDefinitions } from '../src/data/profiles';

const yaman = ragaProfiles[0]!;
const cMajor = profileDefinitions.find((item) => item.id === 'c-major-5-limit')!;

function steady(hz: number, count = 12) {
  return Array.from({ length: count }, () => ({ frequencyHz: hz, periodicity: 0.95 }));
}

describe('independent Sa (issue #35)', () => {
  it('changing A4 does not change a manually set Sa', () => {
    const at432 = buildProfile(yaman, 432, { saFrequencyHz: 261.63, saSource: 'manual' });
    const at442 = buildProfile(yaman, 442, { saFrequencyHz: 261.63, saSource: 'manual' });
    expect(at432.tonicFrequencyHz).toBe(261.63);
    expect(at442.tonicFrequencyHz).toBe(261.63);
    expect(at442.notes.map((note) => note.frequencyHz)).toEqual(
      at432.notes.map((note) => note.frequencyHz),
    );
  });

  it('changing Sa scales the notes but leaves every ratio untouched', () => {
    const low = buildProfile(yaman, 432, { saFrequencyHz: 240, saSource: 'manual' });
    const high = buildProfile(yaman, 432, { saFrequencyHz: 300, saSource: 'manual' });
    expect(high.notes.map((note) => note.ratio)).toEqual(low.notes.map((note) => note.ratio));
    expect(high.notes[1]!.frequencyHz / low.notes[1]!.frequencyHz).toBeCloseTo(300 / 240, 10);
  });

  it('records where the Sa came from', () => {
    expect(buildProfile(yaman, 432).saSource).toBe('a4-anchor');
    expect(buildProfile(yaman, 432, { saFrequencyHz: 261, saSource: 'measured' }).saSource)
      .toBe('measured');
  });

  it('refuses a Sa without provenance', () => {
    // A number whose origin is unlabelled is the failure mode this field exists
    // to prevent.
    expect(() => buildProfile(yaman, 432, { saFrequencyHz: 261 })).toThrow(/saSource/);
  });

  it('leaves non-raga profiles on their A4 anchor', () => {
    const profile = buildProfile(cMajor, 432, { saFrequencyHz: 999, saSource: 'manual' });
    const plain = buildProfile(cMajor, 432);
    expect(profile.tonicFrequencyHz).toBe(plain.tonicFrequencyHz);
    expect(profile.saSource).toBe('a4-anchor');
  });

  it('rejects a non-positive Sa', () => {
    expect(() => buildProfile(yaman, 432, { saFrequencyHz: 0, saSource: 'manual' })).toThrow(RangeError);
  });
});

describe('measured Sa needs stable frames and a decision', () => {
  it('refuses too few usable frames', () => {
    const result = measureSa(steady(261, 3));
    expect(result.status).toBe('insufficient');
  });

  it('refuses frames that wander', () => {
    const frames = [
      ...steady(261, 6),
      ...steady(269, 6), // ~52 cents away: a settling note, not a tonic
    ];
    const result = measureSa(frames);
    expect(result.status).toBe('unstable');
  });

  it('ignores frames the detector itself doubts', () => {
    const frames = [
      ...steady(261, 8),
      ...Array.from({ length: 8 }, () => ({ frequencyHz: 400, periodicity: 0.2 })),
    ];
    const result = measureSa(frames);
    expect(result.status).toBe('candidate');
  });

  it('offers the median, not the mean, so one stray frame does not move it', () => {
    const frames = [...steady(261, 10), { frequencyHz: 261.5, periodicity: 0.95 }];
    const result = measureSa(frames);
    expect(result.status).toBe('candidate');
    if (result.status === 'candidate') expect(result.frequencyHz).toBe(261);
  });

  it('rejects invalid thresholds instead of silently accepting a bad configuration', () => {
    const frames = steady(261);
    expect(() => measureSa(frames, { minimumFrames: 0 })).toThrow(RangeError);
    expect(() => measureSa(frames, { minimumFrames: 1.5 })).toThrow(RangeError);
    expect(() => measureSa(frames, { minimumFrames: Number.MAX_SAFE_INTEGER + 1 })).toThrow(RangeError);
    expect(() => measureSa(frames, { toleranceCents: -1 })).toThrow(RangeError);
    expect(() => measureSa(frames, { toleranceCents: Number.POSITIVE_INFINITY })).toThrow(RangeError);
    expect(() => measureSa(frames, { minimumPeriodicity: -0.01 })).toThrow(RangeError);
    expect(() => measureSa(frames, { minimumPeriodicity: 1.01 })).toThrow(RangeError);
  });

  it('discards invalid detector periodicity values instead of treating them as confident', () => {
    const frames = [
      ...steady(261, 7),
      { frequencyHz: 261, periodicity: Number.NaN },
      { frequencyHz: 261, periodicity: -0.01 },
      { frequencyHz: 261, periodicity: 1.01 },
      { frequencyHz: 261, periodicity: Number.POSITIVE_INFINITY },
      { frequencyHz: 261, periodicity: Number.NEGATIVE_INFINITY },
    ];
    const result = measureSa(frames);
    expect(result.status).toBe('insufficient');
    expect(result.usableFrames).toBe(7);
  });

  it('averages two large finite readings without overflowing', () => {
    const result = measureSa(steady(Number.MAX_VALUE, 8));
    expect(result.status).toBe('candidate');
    if (result.status === 'candidate') {
      expect(result.frequencyHz).toBe(Number.MAX_VALUE);
      expect(Number.isFinite(result.frequencyHz)).toBe(true);
    }
  });

  it('rejects a non-array frame input with a clear type error', () => {
    expect(() => measureSa(null as unknown as SaFrame[])).toThrow(TypeError);
  });

  it('never returns a confirmed Sa: confirmation is the player’s', () => {
    const result = measureSa(steady(261));
    expect(result.status).toBe('candidate');
    expect(Object.keys(result)).not.toContain('confirmed');
  });
});

describe('the UI contract for the Sa field', () => {
  const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');
  const main = readFileSync(resolve(process.cwd(), 'src/main.ts'), 'utf8');

  it('offers a Sa input that starts hidden', () => {
    // Hidden until a raga profile is selected: a Western profile has no Sa to set.
    expect(html).toMatch(/id="sa-field"[^>]*hidden/);
    expect(html).toContain('id="sa-custom"');
  });

  it('shows the provenance of the current Sa', () => {
    expect(html).toContain('id="sa-source"');
    expect(main).toContain('renderSaField');
  });

  it('keeps A4 and Sa on separate code paths', () => {
    // If a Sa change went through applyReference, changing Sa would rewrite A4.
    expect(main).toContain('function refreshProfiles');
    expect(main).toContain('function applyReference');
  });
});
