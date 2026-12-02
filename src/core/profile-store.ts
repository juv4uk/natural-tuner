import type { ProfileDefinition } from './scale';
import { parseProfileDefinition, serializeProfileDefinition } from './profile-io';

/**
 * Keep imported profiles across page reloads.
 *
 * Until now an imported profile lived for one page session, and the README says so:
 * "Imported profiles remain in the current page session; export them to keep a portable
 * copy." That is fine for a one-off experiment and wrong for a musician whose own tuning
 * table is the reason they opened the app - they had to import it again after every
 * reload.
 *
 * What is stored is the profile definition, never a measured pitch: a profile is a
 * statement about intervals, and those survive a reload. The Sa of a physical instrument
 * does not, and is deliberately not persisted here.
 */

export const IMPORTED_PROFILES_STORAGE_KEY = 'natural-tuner.imported-profiles.v1';
export const MAX_IMPORTED_PROFILES = 24;

export interface StoredProfilesResult {
  definitions: ProfileDefinition[];
  /** Profiles that could not be read, kept as a count so the UI can say so plainly. */
  rejected: number;
}

export function serializeImportedProfiles(definitions: readonly ProfileDefinition[]): string {
  if (definitions.length > MAX_IMPORTED_PROFILES) {
    throw new RangeError(
      `Не більше ${MAX_IMPORTED_PROFILES} імпортованих профілів: більше не вміщається у сховище браузера.`,
    );
  }
  // Stored as v1 documents, not as the internal shape: the store must not become a
  // second format that drifts from the one the export button writes.
  return JSON.stringify(
    definitions.map((definition) => JSON.parse(serializeProfileDefinition(definition)) as unknown),
  );
}

export function parseImportedProfiles(text: string): StoredProfilesResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new TypeError('Збережені профілі пошкоджені: це не JSON.');
  }
  if (!Array.isArray(raw)) {
    throw new TypeError('Збережені профілі мусять бути списком.');
  }

  const definitions: ProfileDefinition[] = [];
  const seen = new Set<string>();
  let rejected = 0;

  for (const entry of raw) {
    try {
      // Round-tripping through the v1 parser means a stored profile is held to exactly
      // the same rules as one imported from a file - the store is not a second format.
      const definition = parseProfileDefinition(JSON.stringify(entry));
      if (seen.has(definition.id)) {
        rejected += 1;
        continue;
      }
      seen.add(definition.id);
      definitions.push(definition);
    } catch {
      // One broken profile must not take the rest with it.
      rejected += 1;
    }
  }

  return { definitions, rejected };
}
