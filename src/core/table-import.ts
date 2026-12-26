import type { ProfileDefinition, ProfileNoteDefinition } from './scale';
import type { RationalRatio } from './ratios';
import { simplifyRatio } from './ratios';

/**
 * Import an arbitrary tuning table written as CSV.
 *
 * The canonical table in `docs/data/nat-tuning-table.csv` has always been handled by
 * a parser that lives inside its own test. That works for one file and not for a
 * musician who has their own table, which is why the roadmap kept "arbitrary CSV
 * import" open. This module is that parser, out of the test and into the app.
 *
 * Format, one row per degree:
 *
 *     label,ratio,f1,f2,...,fN
 *
 * `label` is free text; `ratio` is an exact fraction such as `6/5` (a bare integer is
 * read as `n/1`); the remaining columns are optional measured frequencies. Blank lines
 * and lines starting with `#` are ignored.
 */

export interface TuningTableRow {
  /** Text from the first column, kept exactly as written. */
  label: string;
  ratio: RationalRatio;
  /** Measured frequencies from the third column on, in Hz. */
  frequenciesHz: number[];
}

export interface TuningTableImportOptions {
  id: string;
  name: string;
  /** Where the table came from. Required: a project choice is never presented as a standard. */
  source: string;
  description?: string;
  /**
   * Ratio of the A4 reference note to the table's origin row.
   *
   * A CSV does not say what its first row is relative to, so this cannot be inferred
   * from the file. When it is omitted the import assumes `1/1` and appends that
   * assumption to `source`, so nobody reads it as a property of the table.
   */
  anchor?: RationalRatio;
}

const NOTE_OCTAVE = /^([A-G][♯♭#b]?)(-?\d)$/u;
const RATIO = /^(\d+)(?:\s*\/\s*(\d+))?$/u;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function assertNonEmpty(value: unknown, label: string): asserts value is string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new TypeError(`${label} must be a non-empty string.`);
  }
}

function assertRatio(ratio: RationalRatio, label: string): void {
  if (!isRecord(ratio)) {
    throw new TypeError(`${label} must be a ratio object.`);
  }
  const { numerator, denominator } = ratio;
  if (
    !Number.isSafeInteger(numerator) ||
    !Number.isSafeInteger(denominator) ||
    (numerator as number) <= 0 ||
    (denominator as number) <= 0
  ) {
    throw new RangeError(`${label} must contain positive integer terms.`);
  }
}

function parseRatioCell(cell: string, lineNumber: number): RationalRatio {
  const match = RATIO.exec(cell);
  if (match === null) {
    throw new TypeError(
      `Рядок ${lineNumber}: відношення «${cell}» не є дробом виду 6/5 або цілим числом.`,
    );
  }
  const numerator = Number(match[1]);
  const denominator = match[2] === undefined ? 1 : Number(match[2]);
  if (denominator === 0) {
    throw new RangeError(`Рядок ${lineNumber}: знаменник відношення не може бути нулем.`);
  }
  if (numerator === 0) {
    throw new RangeError(`Рядок ${lineNumber}: чисельник відношення не може бути нулем.`);
  }
  // Комірка CSV може містити ціле, довше за 2^53−1. `Number()` таке число тихо
  // округлить (9007199254740993 стане 9007199254740992), і вся таблиця непомітно
  // поповзе. Тому відмовляємо тут — так само, як `assertRatio` робить для якоря.
  if (!Number.isSafeInteger(numerator) || !Number.isSafeInteger(denominator)) {
    throw new RangeError(
      `Рядок ${lineNumber}: відношення «${cell}» має ціле понад безпечну межу точності 9007199254740991; таке число не читається без округлення.`,
    );
  }
  return { numerator, denominator };
}

function parseFrequencyCell(cell: string, lineNumber: number, column: number): number {
  const value = Number(cell);
  if (!Number.isFinite(value) || value <= 0) {
    throw new RangeError(
      `Рядок ${lineNumber}, колонка ${column}: «${cell}» не є додатною частотою.`,
    );
  }
  return value;
}

export function parseTuningTableCsv(text: string): TuningTableRow[] {
  if (typeof text !== 'string') {
    throw new TypeError('Таблиця мусить бути текстом у форматі CSV.');
  }

  const rows: TuningTableRow[] = [];
  const seen = new Map<string, number>();

  text.split(/\r?\n/u).forEach((rawLine, index) => {
    const lineNumber = index + 1;
    const line = rawLine.trim();
    if (line.length === 0 || line.startsWith('#')) {
      return;
    }

    const cells = line.split(',').map((cell) => cell.trim());

    // The canonical table ends with a row of empty cells: a separator, not a degree.
    // A row that is empty *in the first column only* is still an error, because that
    // is a broken row rather than a separator.
    if (cells.every((cell) => cell.length === 0)) {
      return;
    }

    const label = cells[0] ?? '';
    const ratioCell = cells[1] ?? '';

    if (label.length === 0) {
      throw new TypeError(`Рядок ${lineNumber}: перша колонка (назва ступеня) порожня.`);
    }
    if (ratioCell.length === 0) {
      throw new TypeError(
        `Рядок ${lineNumber}: друга колонка мусить містити відношення, наприклад 6/5.`,
      );
    }

    const ratio = parseRatioCell(ratioCell, lineNumber);

    // A malformed frequency is an error rather than a skipped cell: dropping it would
    // silently change the table the musician handed over.
    const frequenciesHz = cells
      .slice(2)
      .filter((cell) => cell.length > 0)
      .map((cell, offset) => parseFrequencyCell(cell, lineNumber, offset + 3));

    const key = `${label}\u0000${ratio.numerator}/${ratio.denominator}`;
    const previous = seen.get(key);
    if (previous !== undefined) {
      throw new TypeError(
        `Рядок ${lineNumber}: «${label} ${ratio.numerator}/${ratio.denominator}» уже є в рядку ${previous}.`,
      );
    }
    seen.set(key, lineNumber);

    rows.push({ label, ratio, frequenciesHz });
  });

  if (rows.length === 0) {
    throw new TypeError('Таблиця не містить жодного рядка зі ступенем.');
  }
  if (rows.length < 2) {
    throw new TypeError(
      'Таблиця мусить містити щонайменше два ступені: один ступінь не утворює строю.',
    );
  }

  return rows;
}

function octaveOf(label: string): number {
  const match = NOTE_OCTAVE.exec(label);
  if (match === null) {
    return 0;
  }
  const octave = Number(match[2]);
  return Number.isFinite(octave) ? octave : 0;
}

export function tableRowsToProfile(
  rows: readonly TuningTableRow[],
  options: TuningTableImportOptions,
): ProfileDefinition {
  if (rows.length < 2) {
    throw new TypeError('Для профілю потрібні щонайменше два ступені.');
  }
  assertNonEmpty(options.id, 'Profile id');
  assertNonEmpty(options.name, 'Profile name');
  assertNonEmpty(options.source, 'Profile source');

  const anchor = options.anchor ?? { numerator: 1, denominator: 1 };
  assertRatio(anchor, 'Profile anchor');

  const notes: ProfileNoteDefinition[] = rows.map((row, index) => ({
    id: `${options.id}-${index + 1}`,
    degree: `P${index + 1}`,
    label: row.label,
    octave: octaveOf(row.label),
    ratio: simplifyRatio(row.ratio),
    context: `Позиція ${index + 1} таблиці · ${row.ratio.numerator}/${row.ratio.denominator}`,
  }));

  const anchorNote =
    options.anchor === undefined
      ? ' Базу відліку не вказано в таблиці, тому імпорт припускає A4 = 1/1 від першого рядка; якщо це не так, вкажіть anchor явно.'
      : '';

  return {
    id: options.id,
    name: options.name,
    description:
      options.description ??
      `Імпортована таблиця: ${rows.length} ступенів. Точні відношення з файлу, без округлення.`,
    tonicLabel: rows[0]!.label,
    anchor,
    source: `${options.source}${anchorNote}`,
    notes,
  };
}

export interface TableDrift {
  /** Label of the row whose measured frequency disagrees with its ratio. */
  label: string;
  /** Index of the frequency column that was compared (1-based, as in the file). */
  column: number;
  /** How far the measured frequency sits from the ratio, in cents. */
  cents: number;
}

/**
 * Compare each row's measured frequencies with the ratios the same table declares.
 *
 * The comparison is anchor-free on purpose: it uses the *first* row that has a
 * frequency in the same column as the reference, so it says nothing about absolute
 * pitch and everything about whether the file agrees with itself. A table whose
 * frequencies and ratios disagree is a table with a typo, and that is worth saying
 * before the musician tunes to it.
 *
 * Rows without frequencies, and columns where the reference row has no value, are
 * skipped rather than guessed.
 */
export function findTableDrift(
  rows: readonly TuningTableRow[],
  toleranceCents = 1,
): TableDrift[] {
  if (!Number.isFinite(toleranceCents) || toleranceCents < 0) {
    throw new RangeError('Допуск розбіжності мусить бути скінченним і невід’ємним.');
  }
  if (rows.length < 2) {
    return [];
  }

  const drift: TableDrift[] = [];
  const columnCount = Math.max(...rows.map((row) => row.frequenciesHz.length));

  for (let column = 0; column < columnCount; column += 1) {
    const reference = rows.find((row) => row.frequenciesHz[column] !== undefined);
    if (reference === undefined) {
      continue;
    }
    const referenceHz = reference.frequenciesHz[column]!;
    const referenceRatio = reference.ratio.numerator / reference.ratio.denominator;

    for (const row of rows) {
      const measured = row.frequenciesHz[column];
      if (measured === undefined || row === reference) {
        continue;
      }
      const expected = referenceHz * (row.ratio.numerator / row.ratio.denominator) / referenceRatio;
      const cents = 1200 * Math.log2(measured / expected);
      if (Math.abs(cents) > toleranceCents) {
        drift.push({ label: row.label, column: column + 1, cents });
      }
    }
  }

  return drift;
}

export function importTuningTable(
  text: string,
  options: TuningTableImportOptions,
): ProfileDefinition {
  return tableRowsToProfile(parseTuningTableCsv(text), options);
}
