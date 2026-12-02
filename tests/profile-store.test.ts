import { describe, expect, it } from 'vitest';
import {
  MAX_IMPORTED_PROFILES,
  parseImportedProfiles,
  serializeImportedProfiles,
} from '../src/core/profile-store';
import { ragaProfiles } from '../src/data/ragas';
import { profileDefinitions } from '../src/data/profiles';

const sample = () => ragaProfiles[0]!;

describe('imported profile store', () => {
  it('round-trips a profile without changing its ratios', () => {
    const text = serializeImportedProfiles([sample()]);
    const { definitions, rejected } = parseImportedProfiles(text);
    expect(rejected).toBe(0);
    expect(definitions).toHaveLength(1);
    expect(definitions[0]!.notes.map((note) => note.ratio))
      .toEqual(sample().notes.map((note) => note.ratio));
  });

  it('keeps the source, because provenance is not decoration', () => {
    const { definitions } = parseImportedProfiles(serializeImportedProfiles([sample()]));
    expect(definitions[0]!.source).toBe(sample().source);
  });

  it('survives several profiles at once', () => {
    const { definitions } = parseImportedProfiles(
      serializeImportedProfiles([sample(), ragaProfiles[1]!]),
    );
    expect(definitions.map((item) => item.id)).toEqual([sample().id, ragaProfiles[1]!.id]);
  });

  it('reports a broken entry without losing the healthy ones', () => {
    const healthy = JSON.parse(serializeImportedProfiles([sample()])) as unknown[];
    const text = JSON.stringify([...healthy, { format: 'nonsense' }, { id: 'x' }]);
    const { definitions, rejected } = parseImportedProfiles(text);
    expect(definitions).toHaveLength(1);
    expect(rejected).toBe(2);
  });

  it('drops a duplicate id rather than loading the same profile twice', () => {
    const healthy = JSON.parse(serializeImportedProfiles([sample()])) as unknown[];
    const { definitions, rejected } = parseImportedProfiles(JSON.stringify([...healthy, ...healthy]));
    expect(definitions).toHaveLength(1);
    expect(rejected).toBe(1);
  });

  it('refuses text that is not JSON', () => {
    expect(() => parseImportedProfiles('not json')).toThrow(/не JSON/);
  });

  it('refuses a stored value that is not a list', () => {
    expect(() => parseImportedProfiles('{"id":"x"}')).toThrow(/списком/);
  });

  it('refuses more profiles than the browser can be trusted to hold', () => {
    const tooMany = Array.from({ length: MAX_IMPORTED_PROFILES + 1 }, (_, index) => ({
      ...sample(),
      id: `${sample().id}-${index}`,
    }));
    expect(() => serializeImportedProfiles(tooMany)).toThrow(/Не більше/);
  });

  it('holds stored profiles to the same rules as imported ones', () => {
    // The store is not a second format: a stored profile goes through parseProfileDefinition
    // exactly like one read from a file, so a field the file format forbids is refused here.
    const broken = { ...JSON.parse(serializeImportedProfiles([sample()]))[0], unexpected: 1 };
    const { rejected } = parseImportedProfiles(JSON.stringify([broken]));
    expect(rejected).toBe(1);
  });

  it('works for every built-in profile', () => {
    for (const definition of profileDefinitions) {
      const { definitions, rejected } = parseImportedProfiles(
        serializeImportedProfiles([definition]),
      );
      expect(rejected, definition.id).toBe(0);
      expect(definitions[0]!.notes.length, definition.id).toBe(definition.notes.length);
    }
  });
});
