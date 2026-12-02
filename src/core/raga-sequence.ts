import type { TuningNote, TuningProfile } from './scale';

export type RagaSequenceKind = 'aroha' | 'avaroha' | 'pakad';
export type RagaDegreeRole = 'vaadi' | 'samvadi' | 'ordinary';

export interface RagaSequenceStep {
  index: number;
  swara: string;
  degree: string;
  noteId: string;
  label: string;
  ratio: { numerator: number; denominator: number };
  frequencyHz: number;
  role: RagaDegreeRole;
}

interface ParsedSwara {
  token: string;
  baseDegree: string;
  exactDegree: string;
  lowerOctaves: number;
  upperOctaves: number;
}

/**
 * Split the notation used by the researched raga records.
 *
 * A leading dot marks a lower octave, apostrophes mark an upper octave, and
 * the caret is part of the tivra Ma degree (M^). The middle dot is only a
 * phrase separator; it is not a sung note.
 */
export function parseSargamNotation(notation: string): string[] {
  return notation
    .replace(/[·,;|]/gu, ' ')
    .trim()
    .split(/\s+/u)
    .filter(Boolean);
}

function parseSwara(token: string): ParsedSwara {
  const match = /^(\.*)([SRGMPDNsrgmpdn])(\^)?('*)$/u.exec(token);
  if (!match) {
    throw new TypeError('Непідтримуваний знак sargam: ' + token);
  }

  const lowerOctaveMarks = match[1] ?? '';
  const upperOctaveMarks = match[4] ?? '';
  if (lowerOctaveMarks.length > 0 && upperOctaveMarks.length > 0) {
    throw new TypeError('Знаки нижньої та верхньої октави не можна поєднувати: ' + token);
  }

  const degreeSymbol = match[2];
  if (!degreeSymbol) throw new TypeError('Порожній ступінь sargam: ' + token);
  const baseDegree = degreeSymbol + (match[3] ?? '');
  const upperMarkCount = (match[4] ?? '').length;
  return {
    token,
    baseDegree,
    exactDegree: baseDegree + (match[4] ?? ''),
    lowerOctaves: match[1]!.length,
    upperOctaves: upperMarkCount,
  };
}

function preferredNote(notes: readonly TuningNote[], degree: string): TuningNote | undefined {
  const matches = notes.filter((note) => note.degree === degree);
  return matches.find((note) => note.isAlternative !== true) ?? matches[0];
}

function adjustedRatio(
  ratio: TuningNote['ratio'],
  octaveShift: number,
): { numerator: number; denominator: number } {
  if (octaveShift > 0) {
    return { numerator: ratio.numerator * 2 ** octaveShift, denominator: ratio.denominator };
  }
  if (octaveShift < 0) {
    return { numerator: ratio.numerator, denominator: ratio.denominator * 2 ** -octaveShift };
  }
  return { numerator: ratio.numerator, denominator: ratio.denominator };
}

function resolveSwara(
  profile: TuningProfile,
  token: string,
  index: number,
): RagaSequenceStep {
  const parsed = parseSwara(token);
  const exact = preferredNote(profile.notes, parsed.exactDegree);
  const base = exact ? undefined : preferredNote(profile.notes, parsed.baseDegree);
  const note = exact ?? base;

  if (!note) {
    throw new RangeError(
      'Ступінь ' + token + ' відсутній у профілі «' + profile.name + '».',
    );
  }

  // S' is stored as its own degree in the source tables. For an unlisted
  // register, the same rational degree is shifted by an exact power of two.
  const octaveShift = (exact ? 0 : parsed.upperOctaves) - parsed.lowerOctaves;
  const frequencyHz = note.frequencyHz * 2 ** octaveShift;
  if (!Number.isFinite(frequencyHz) || frequencyHz <= 0 || frequencyHz >= 12_000) {
    throw new RangeError('Частота ступеня ' + token + ' поза робочим діапазоном.');
  }

  const role: RagaDegreeRole =
    parsed.baseDegree === profile.raga?.vaadi ? 'vaadi'
    : parsed.baseDegree === profile.raga?.samvadi ? 'samvadi'
    : 'ordinary';

  return {
    index,
    swara: token,
    degree: parsed.baseDegree,
    noteId: note.id,
    label: note.label,
    ratio: adjustedRatio(note.ratio, octaveShift),
    frequencyHz,
    role,
  };
}

/**
 * Resolve aroha, avaroha or pakad to exact frequencies in the current profile.
 * Raga profiles are built against the player's explicitly supplied Sa first.
 * Alternative reconstructions remain in the source data; this practice player
 * uses the primary entry for each degree by default.
 */
export function resolveRagaSequence(
  profile: TuningProfile,
  kind: RagaSequenceKind,
): RagaSequenceStep[] {
  if (!profile.raga) {
    throw new TypeError('Послідовність доступна лише для профілю раґи.');
  }

  const notation = kind === 'pakad'
    ? profile.raga.pakad ?? ''
    : profile.raga[kind].join(' ');

  if (!notation.trim()) {
    throw new RangeError('Для цієї раґи не задано характерної фрази pakad.');
  }

  const tokens = parseSargamNotation(notation);
  if (tokens.length === 0) {
    throw new RangeError('Послідовність не містить нот.');
  }

  return tokens.map((token, index) => resolveSwara(profile, token, index));
}
