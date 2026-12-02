import { describe, expect, it } from 'vitest';
import { buildRagaPracticeLink } from '../src/core/raga-practice-link';
import { buildProfile } from '../src/core/scale';
import { ragaProfiles } from '../src/data/ragas';

const yaman = ragaProfiles.find((profile) => profile.id === 'raga-yaman-5lim')!;

describe('raga practice hand-off', () => {
  it('transfers the selected Sa and its provenance under a project-site base path', () => {
    const profile = buildProfile(yaman, 432, {
      saFrequencyHz: 177.5,
      saSource: 'measured',
    });
    const link = buildRagaPracticeLink('https://example.test/natural-tuner/', profile);
    const url = new URL(link.href);

    expect(url.pathname).toBe('/natural-tuner/raga-practice.html');
    expect(url.searchParams.get('raga')).toBe('raga-yaman-5lim');
    expect(url.searchParams.get('sa')).toBe('177.50');
    expect(url.searchParams.get('sa-source')).toBe('measured');
    expect(link.saFrequencyHz).toBe(177.5);
    expect(link.saSource).toBe('measured');
  });

  it('does not turn an A4-derived anchor into an invented Sa', () => {
    const profile = buildProfile(yaman, 432);
    const link = buildRagaPracticeLink('https://example.test/natural-tuner/', profile);
    const url = new URL(link.href);

    expect(profile.saSource).toBe('a4-anchor');
    expect(url.searchParams.get('raga')).toBe('raga-yaman-5lim');
    expect(url.searchParams.has('sa')).toBe(false);
    expect(url.searchParams.has('sa-source')).toBe(false);
    expect(link.saFrequencyHz).toBeNull();
    expect(link.saSource).toBeNull();
  });

  it('keeps manually selected Sa as manual when opening the practice page', () => {
    const profile = buildProfile(yaman, 442, {
      saFrequencyHz: 261.63,
      saSource: 'manual',
    });
    const url = new URL(buildRagaPracticeLink('https://example.test/', profile).href);

    expect(url.searchParams.get('sa')).toBe('261.63');
    expect(url.searchParams.get('sa-source')).toBe('manual');
  });

  it('rejects non-raga profiles rather than generating a misleading link', () => {
    const western = buildProfile({
      id: 'western', name: 'Western', description: '', tonicLabel: 'C4',
      anchor: { numerator: 5, denominator: 3 }, source: 'test',
      notes: [],
    }, 432);
    expect(() => buildRagaPracticeLink('https://example.test/', western)).toThrow(/лише для профілю раґи/u);
  });
});
