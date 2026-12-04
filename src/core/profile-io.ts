import type { ProfileDefinition, ProfileNoteDefinition } from './scale';
import type { RationalRatio } from './ratios';

const FORMAT_ID = 'natural-tuner-profile';
const FORMAT_VERSION = 1;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function assertOnlyKeys(
  value: Record<string, unknown>,
  allowed: readonly string[],
  label: string,
): void {
  const unexpected = Object.keys(value).filter((key) => !allowed.includes(key));
  if (unexpected.length > 0) {
    throw new TypeError(`${label}: непідтримувані поля — ${unexpected.join(', ')}.`);
  }
}

function assertNonEmptyString(value: unknown, label: string): asserts value is string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new TypeError(`${label}: очікується непорожній рядок.`);
  }
}

function assertPositiveInteger(value: unknown, label: string): asserts value is number {
  if (!Number.isSafeInteger(value) || (value as number) <= 0) {
    throw new TypeError(`${label}: очікується додатне ціле число.`);
  }
}

function greatestCommonDivisor(first: number, second: number): number {
  let a = first;
  let b = second;
  while (b !== 0) {
    const remainder = a % b;
    a = b;
    b = remainder;
  }
  return a;
}

function parseRatio(value: unknown, label: string): RationalRatio {
  if (!isRecord(value)) throw new TypeError(`${label}: очікується обʼєкт відношення.`);
  assertOnlyKeys(value, ['numerator', 'denominator'], label);
  assertPositiveInteger(value.numerator, `${label}.numerator`);
  assertPositiveInteger(value.denominator, `${label}.denominator`);
  if (greatestCommonDivisor(value.numerator, value.denominator) !== 1) {
    throw new TypeError(`${label}: дріб мусить бути скороченим до найменших членів.`);
  }
  return { numerator: value.numerator, denominator: value.denominator };
}

function validateDefinition(value: unknown): ProfileDefinition {
  if (!isRecord(value)) throw new TypeError('Документ профілю мусить бути JSON-обʼєктом.');
  assertOnlyKeys(
    value,
    ['id', 'name', 'description', 'tonicLabel', 'anchor', 'source', 'notes', 'movableSa'],
    'profile',
  );

  assertNonEmptyString(value.id, 'profile.id');
  assertNonEmptyString(value.name, 'profile.name');
  assertNonEmptyString(value.description, 'profile.description');
  assertNonEmptyString(value.tonicLabel, 'profile.tonicLabel');
  assertNonEmptyString(value.source, 'profile.source');

  // Optional so files written before the field existed still import. When it is
  // present it must be a boolean: a profile either follows the player's Sa or it
  // does not, and "maybe" is not a state the tuner can render.
  if (value.movableSa !== undefined && typeof value.movableSa !== 'boolean') {
    throw new TypeError('profile.movableSa: очікується булеве значення.');
  }

  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(value.id)) {
    throw new TypeError('profile.id: очікується kebab-case з малих літер.');
  }

  const anchor = parseRatio(value.anchor, 'profile.anchor');
  if (!Array.isArray(value.notes) || value.notes.length === 0) {
    throw new TypeError('profile.notes мусить містити бодай одну ноту.');
  }

  const ids = new Set<string>();
  const notes = value.notes.map((item, index): ProfileNoteDefinition => {
    const label = `profile.notes[${index}]`;
    if (!isRecord(item)) throw new TypeError(`${label}: очікується обʼєкт.`);
    assertOnlyKeys(item, ['id', 'degree', 'label', 'octave', 'ratio', 'context', 'isAlternative'], label);
    assertNonEmptyString(item.id, `${label}.id`);
    assertNonEmptyString(item.degree, `${label}.degree`);
    assertNonEmptyString(item.label, `${label}.label`);

    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(item.id)) {
      throw new TypeError(`${label}.id: очікується kebab-case з малих літер.`);
    }
    if (ids.has(item.id)) throw new TypeError(`Повторений id ноти: ${item.id}.`);
    ids.add(item.id);

    if (!Number.isSafeInteger(item.octave) || (item.octave as number) < 0 || (item.octave as number) > 10) {
      throw new TypeError(`${label}.octave: очікується ціле число від 0 до 10.`);
    }
    if (item.context !== undefined && typeof item.context !== 'string') {
      throw new TypeError(`${label}.context: очікується рядок.`);
    }
    if (item.isAlternative !== undefined && typeof item.isAlternative !== 'boolean') {
      throw new TypeError(`${label}.isAlternative: очікується булеве значення.`);
    }

    return {
      id: item.id,
      degree: item.degree,
      label: item.label,
      octave: item.octave as number,
      ratio: parseRatio(item.ratio, `${label}.ratio`),
      ...(item.context === undefined ? {} : { context: item.context }),
      ...(item.isAlternative === undefined ? {} : { isAlternative: item.isAlternative }),
    };
  });

  return {
    id: value.id,
    name: value.name,
    description: value.description,
    tonicLabel: value.tonicLabel,
    anchor,
    source: value.source,
    notes,
    ...(value.movableSa === undefined ? {} : { movableSa: value.movableSa }),
  };
}

/** Serialize a declarative profile; resolved Hz values are intentionally excluded. */
export function serializeProfileDefinition(definition: ProfileDefinition, space = 2): string {
  // `raga` is deliberately not exported. Aroha, vaadi and samvadi are claims
  // about a tradition, sourced and disputed in equal measure; putting them in a
  // portable file would invite a user to edit a scholarly statement as if it
  // were a tuning parameter. The pitch table travels; the raga description stays
  // with the app that can cite it.
  const { raga: _raga, ...portable } = definition;
  const validated = validateDefinition(portable as ProfileDefinition);
  return JSON.stringify(
    {
      format: FORMAT_ID,
      version: FORMAT_VERSION,
      ...validated,
    },
    null,
    space,
  );
}

/** Parse and validate a portable v1 profile without rounding rational terms. */
export function parseProfileDefinition(json: string): ProfileDefinition {
  let document: unknown;
  try {
    document = JSON.parse(json) as unknown;
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'unknown JSON parse error';
    throw new SyntaxError(`Некоректний JSON — ${detail}`);
  }

  if (!isRecord(document)) throw new TypeError('Документ профілю мусить бути JSON-обʼєктом.');
  assertOnlyKeys(
    document,
    ['format', 'version', 'id', 'name', 'description', 'tonicLabel', 'anchor', 'source', 'notes', 'movableSa'],
    'document',
  );
  if (document.format !== FORMAT_ID) throw new TypeError(`Непідтримуваний формат профілю: ${String(document.format)}.`);
  if (document.version !== FORMAT_VERSION) throw new TypeError(`Непідтримувана версія формату профілю: ${String(document.version)}.`);

  const { format: _format, version: _version, ...definition } = document;
  return validateDefinition(definition);
}
