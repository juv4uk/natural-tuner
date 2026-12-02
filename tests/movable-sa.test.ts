import { describe, expect, it } from 'vitest';
import { buildProfile } from '../src/core/scale';
import { indianProfileDefinitions } from '../src/data/indian';
import { profileDefinitions } from '../src/data/profiles';

const built = profileDefinitions.map((definition) => buildProfile(definition, 432));

describe('movable Sa', () => {
  it('is true for every raga and every Indian profile', () => {
    for (const profile of built) {
      const indian = profile.id.startsWith('raga-') || profile.id.startsWith('indian-');
      if (indian) {
        expect(profile.movableSa, `${profile.id} follows the player's Sa`).toBe(true);
      }
    }
  });

  it('is false for the Western profiles, whose base note comes from A4', () => {
    for (const profile of built) {
      if (profile.id.startsWith('raga-') || profile.id.startsWith('indian-')) continue;
      expect(profile.movableSa, profile.id).toBe(false);
    }
  });

  it('covers the shruti lattice, which the raga check used to miss', () => {
    // The field was gated on raga metadata, so the two profiles that need Sa
    // most — the 22 shrutis — had no Sa field at all.
    const ids = indianProfileDefinitions.map((definition) => definition.id);
    expect(ids.length).toBeGreaterThan(0);
    for (const id of ids) {
      const profile = built.find((item) => item.id === id)!;
      expect(profile.movableSa, id).toBe(true);
    }
  });

  it('survives the portable format round trip', () => {
    for (const definition of indianProfileDefinitions) {
      const parsed = JSON.parse(
        JSON.stringify({ ...definition, raga: undefined }),
      );
      expect(parsed.movableSa).toBe(true);
    }
  });
});
