import { describe, expect, it } from 'vitest';
import { buildProfile } from '../src/core/scale';
import { parseProfileDefinition, serializeProfileDefinition } from '../src/core/profile-io';
import { profileDefinitions } from '../src/data/profiles';

describe('portable tuning profile JSON v1', () => {
  it('round-trips every built-in profile without changing rational identities', () => {
    for (const definition of profileDefinitions) {
      const parsed = parseProfileDefinition(serializeProfileDefinition(definition));
      // `raga` is intentionally not portable: aroha, vaadi and samvadi are
      // sourced claims about a tradition, not tuning parameters a user should be
      // able to edit. Everything else must survive the round trip untouched.
      const { raga: _raga, ...portable } = definition;
      expect(parsed).toEqual(portable);
      const original = buildProfile(definition, 432);
      const roundTripped = buildProfile(parsed, 432);
      expect(roundTripped.notes.map((note) => note.frequencyHz)).toEqual(
        original.notes.map((note) => note.frequencyHz),
      );
    }
  });

  it('keeps the reference pitch outside the declarative profile document', () => {
    const json = serializeProfileDefinition(profileDefinitions[0]!);
    expect(json).not.toContain('frequencyHz');
    expect(json).not.toContain('referenceA4Hz');
    expect(json).toContain('"anchor"');
    expect(json).toContain('"numerator": 5');
    expect(json).toContain('"denominator": 3');
  });

  it('rejects malformed JSON and unsupported format versions', () => {
    expect(() => parseProfileDefinition('{')).toThrow(SyntaxError);
    const document = JSON.parse(serializeProfileDefinition(profileDefinitions[0]!));
    document.version = 2;
    expect(() => parseProfileDefinition(JSON.stringify(document))).toThrow(/version/);
  });

  it('rejects non-reduced, unsafe, or zero rational terms', () => {
    const document = JSON.parse(serializeProfileDefinition(profileDefinitions[0]!));
    document.anchor = { numerator: 10, denominator: 6 };
    expect(() => parseProfileDefinition(JSON.stringify(document))).toThrow(/reduced/);

    document.anchor = { numerator: Number.MAX_SAFE_INTEGER + 1, denominator: 3 };
    expect(() => parseProfileDefinition(JSON.stringify(document))).toThrow(/safe integer/);

    document.anchor = { numerator: 5, denominator: 3 };
    document.notes[0].ratio = { numerator: 0, denominator: 1 };
    expect(() => parseProfileDefinition(JSON.stringify(document))).toThrow(/positive safe integer/);
  });

  it('rejects duplicate note identities and unknown fields', () => {
    const document = JSON.parse(serializeProfileDefinition(profileDefinitions[0]!));
    document.notes[1].id = document.notes[0].id;
    expect(() => parseProfileDefinition(JSON.stringify(document))).toThrow(/Duplicate note id/);

    const withUnknown = JSON.parse(serializeProfileDefinition(profileDefinitions[0]!));
    withUnknown.runtimeCache = {};
    expect(() => parseProfileDefinition(JSON.stringify(withUnknown))).toThrow(/unsupported field/);
  });

  it('requires provenance and valid stable profile identities', () => {
    const document = JSON.parse(serializeProfileDefinition(profileDefinitions[0]!));
    document.source = ' ';
    expect(() => parseProfileDefinition(JSON.stringify(document))).toThrow(/source/);

    document.source = 'documented';
    document.id = 'Not Valid';
    expect(() => parseProfileDefinition(JSON.stringify(document))).toThrow(/kebab-case/);
  });
});
