import type {
  ConstantPitchNoteComponent,
  PitchContourComponents,
  StationaryPitchPoint,
} from './pitch-contour-components';

/**
 * Опис фрази зі складових контуру.
 *
 * Фази (глісандо, стояння, пропуск) описують **рух**. Складові описують
 * **музику**: скільки трималася кожна стала нота і де виконавець повернув.
 * Разом це вже фраза, а не набір коливань: «тримав Sa 1,2 с, пішов у Pa за
 * 180 мс, повернувся на Sa».
 *
 * Модуль чистий: жодного DOM, щоб правила форматування можна було перевірити
 * окремо від інтерфейсу.
 */

export interface NoteRow {
  /** Частота ноти, як її видно в таблиці. */
  frequency: string;
  duration: string;
  /** Розкид висоти всередині ноти — те, що відрізняє «тримав рівно» від «тримав із тремтінням». */
  spread: string;
}

export interface TurningRow {
  /** «поворот угору» або «поворот униз». */
  label: string;
  /** Коли це сталося від початку запису. */
  at: string;
  /** Наскільки виразний поворот: менший із двох відхилів по боках. */
  prominence: string;
}

export interface PhraseSummary {
  notes: NoteRow[];
  turnings: TurningRow[];
  /** Одне речення, яке можна прочитати вголос. */
  sentence: string;
}

function formatSeconds(durationMs: number): string {
  return `${(durationMs / 1000).toFixed(2)} с`;
}

function formatHz(frequencyHz: number): string {
  return `${frequencyHz.toFixed(1)} Гц`;
}

function formatCents(cents: number): string {
  return `${cents.toFixed(0)} ¢`;
}

const EXTREMUM_LABEL: Record<'maximum' | 'minimum', string> = {
  maximum: 'поворот угору',
  minimum: 'поворот униз',
};

export function summarizePhrase(components: PitchContourComponents): PhraseSummary {
  const notes = [...components.constantPitchNotes]
    .sort((a, b) => a.startTimeMs - b.startTimeMs)
    .map((note: ConstantPitchNoteComponent) => ({
      frequency: formatHz(note.medianFrequencyHz),
      duration: formatSeconds(note.durationMs),
      spread: formatCents(note.pitchSpreadCents),
    }));

  const turnings = [...components.stationaryPoints]
    .sort((a, b) => a.timeMs - b.timeMs)
    .map((point: StationaryPitchPoint) => ({
      label: EXTREMUM_LABEL[point.extremum],
      at: formatSeconds(point.timeMs),
      prominence: formatCents(point.prominenceCents),
    }));

  // Речення будується з того, що є. Якщо сталих нот не знайдено — так і
  // кажемо: це означає безперервний рух, а не помилку.
  const parts: string[] = [];
  if (notes.length === 0) {
    parts.push('Сталих нот не знайдено: висота весь час рухалась.');
  } else {
    parts.push(
      `Сталих нот: ${notes.length}; найдовша ${notes.reduce(
        (longest, note) => (note.duration > longest.duration ? note : longest),
      ).duration}.`,
    );
  }
  if (turnings.length > 0) {
    parts.push(`Поворотів напрямку: ${turnings.length}.`);
  }

  return { notes, turnings, sentence: parts.join(' ') };
}
