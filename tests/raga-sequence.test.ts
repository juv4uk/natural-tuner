import { describe, expect, it } from 'vitest';
import { buildProfile } from '../src/core/scale';
import { ragaProfiles } from '../src/data/ragas';
import { parseSargamNotation, resolveRagaSequence } from '../src/core/raga-sequence';

function profile(id: string, saFrequencyHz = 220) {
  const definition = ragaProfiles.find((candidate) => candidate.id === id);
  if (!definition) throw new Error('Test raga missing: ' + id);
  return buildProfile(definition, 432, { saFrequencyHz, saSource: 'manual' });
}

describe('sargam notation', () => {
  it('splits phrase separators without losing octave marks or tivra Ma', () => {
    expect(parseSargamNotation('.N R G R S · P M^ G R S')).toEqual([
      '.N', 'R', 'G', 'R', 'S', 'P', 'M^', 'G', 'R', 'S',
    ]);
  });

  it('resolves Yaman aroha to its exact movable Sa and upper Sa', () => {
    const steps = resolveRagaSequence(profile('raga-yaman-5lim'), 'aroha');
    expect(steps.map((step) => step.swara)).toEqual(['S', 'R', 'G', 'M^', 'D', 'N', "S'"]);
    expect(steps[0]?.frequencyHz).toBe(220);
    expect(steps.at(-1)?.frequencyHz).toBe(440);
    expect(steps.at(-1)?.ratio).toEqual({ numerator: 2, denominator: 1 });
    expect(steps.find((step) => step.role === 'vaadi')?.degree).toBe('G');
    expect(steps.find((step) => step.role === 'samvadi')?.degree).toBe('N');
  });

  it('resolves the lower-octave notation in Yaman pakad', () => {
    const steps = resolveRagaSequence(profile('raga-yaman-5lim'), 'pakad');
    expect(steps[0]?.swara).toBe('.N');
    expect(steps[0]?.frequencyHz).toBeCloseTo(220 * 15 / 16, 8);
    expect(steps[0]?.ratio).toEqual({ numerator: 15, denominator: 16 });
  });

  it('keeps Todi lower komal Re and Ga as the primary measured positions', () => {
    const steps = resolveRagaSequence(profile('raga-miyan-ki-todi-5lim'), 'pakad');
    expect(steps.slice(0, 5).map((step) => step.swara)).toEqual(['.d', '.N', 'S', 'r', 'g']);
    expect(steps[3]?.ratio).toEqual({ numerator: 256, denominator: 243 });
    expect(steps[4]?.ratio).toEqual({ numerator: 32, denominator: 27 });
  });

  it('uses the primary Bhairav komal Re and Dha, not alternative comparison points', () => {
    const steps = resolveRagaSequence(profile('raga-bhairav-5lim'), 'aroha');
    const re = steps.find((step) => step.degree === 'r');
    const dha = steps.find((step) => step.degree === 'd');
    expect(re?.ratio).toEqual({ numerator: 16, denominator: 15 });
    expect(dha?.ratio).toEqual({ numerator: 8, denominator: 5 });
    expect(re?.role).toBe('samvadi');
    expect(dha?.role).toBe('vaadi');
  });

  it('rejects contradictory lower- and upper-octave markers', () => {
    const yaman = profile('raga-yaman-5lim');
    const malformed = {
      ...yaman,
      raga: {
        ...yaman.raga!,
        pakad: ".S' R G",
      },
    };

    expect(() => resolveRagaSequence(malformed, 'pakad')).toThrow(/не можна поєднувати/u);
  });

  it('rejects western profiles and does not invent missing ragas or swaras', () => {
    const western = buildProfile({
      id: 'western', name: 'Western', description: '', tonicLabel: 'C4',
      anchor: { numerator: 5, denominator: 3 }, source: 'test',
      notes: [{ id: 'c4', degree: 'I', label: 'C4', octave: 4, ratio: { numerator: 1, denominator: 1 } }],
    }, 432);
    expect(() => resolveRagaSequence(western, 'aroha')).toThrow(/лише для профілю раґи/u);
    const yaman = profile('raga-yaman-5lim');
    const withoutTivraMa = {
      ...yaman,
      notes: yaman.notes.filter((note) => note.degree !== 'M^'),
    };
    expect(() => resolveRagaSequence(withoutTivraMa, 'aroha')).toThrow(/M\^/u);
  });
});
