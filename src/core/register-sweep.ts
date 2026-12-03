import type { TuningProfile } from './scale';
import { registerBreakHz } from './register-break';

/**
 * Перелік ступенів, які тримають дванадцяту.
 *
 * ## Навіщо
 *
 * Дослідження задніх отворів закінчується умовою: свердлити вентиль варто лише
 * тоді, коли другий регістр **не звучить надійно**. Це не питання теорії — це
 * одне вимірювання, і його можна зробити, граючи по одній ноті.
 *
 * Модуль бере те, що вже бачить тюнер, і сам розкладає по ступенях: чи досягнута
 * дванадцята над цим ступенем, чи гравець провалився назад в основну, чи нота
 * нестабільна. Після цього питання «чи потрібен вентиль» має відповідь у числах.
 *
 * ## Чому дванадцята, а не октава
 *
 * Корпус закритий на тростині, тому друга мода — третя гармоніка: 19 півтонів,
 * не 12. Октава над ступенем у нас не регістр, а звичайна нота.
 */

/** Скільки центів вважається «та сама нота». */
export const REGISTER_MATCH_CENTS = 50;

/** Скільки мілісекунд нота мусить протриматися, щоб вважатися взятою. */
export const REGISTER_HOLD_MS = 300;

export type RegisterVerdict =
  /** Дванадцята взята й тримається. */
  | 'sustained'
  /** Нота провалилася назад в основну — класичний «grunt». */
  | 'fell-back'
  /** Висота між регістрами: гравець намагався, але не влучив. */
  | 'between'
  /** Ще не пробували. */
  | 'not-attempted';

export interface RegisterObservation {
  degreeId: string;
  /** Найвища стабільна нота, яку вдалося втримати на цьому ступені. */
  reachedHz: number;
  /** Скільки вона трималася. */
  holdMs: number;
}

export interface DegreeRegisterStatus {
  degreeId: string;
  label: string;
  fundamentalHz: number;
  /** Дванадцята над цим ступенем — ціль. */
  targetHz: number;
  verdict: RegisterVerdict;
  /** Наскільки досягнута нота відійшла від цілі, у центах. Порожньо, якщо не пробували. */
  centsOffTarget: number | null;
}

export interface RegisterSweep {
  degrees: DegreeRegisterStatus[];
  sustainedCount: number;
  attemptedCount: number;
  /** Чи можна з цього робити висновок про потребу у вентилі. */
  conclusive: boolean;
  sentence: string;
}

function centsBetween(a: number, b: number): number {
  return 1200 * Math.log2(a / b);
}

/**
 * Що сталося з однією спробою.
 *
 * Порядок перевірок важливий: спершу «тримається», бо стабільна дванадцята —
 * єдиний результат, який справді означає «вентиль не потрібен». Потім
 * «провалився», бо це діагноз, а не похибка.
 */
export function classifyRegisterAttempt(
  fundamentalHz: number,
  reachedHz: number,
  holdMs: number,
): RegisterVerdict {
  if (!Number.isFinite(reachedHz) || reachedHz <= 0) return 'not-attempted';
  if (!Number.isFinite(holdMs) || holdMs <= 0) return 'not-attempted';

  const targetHz = registerBreakHz(fundamentalHz);
  const centsOffTarget = centsBetween(reachedHz, targetHz);
  const centsOffFundamental = centsBetween(reachedHz, fundamentalHz);

  if (Math.abs(centsOffFundamental) <= REGISTER_MATCH_CENTS) return 'fell-back';
  if (Math.abs(centsOffTarget) <= REGISTER_MATCH_CENTS && holdMs >= REGISTER_HOLD_MS) {
    return 'sustained';
  }
  if (Math.abs(centsOffTarget) <= REGISTER_MATCH_CENTS) return 'between';
  return 'between';
}

/**
 * Перелік по всіх ступенях профілю.
 *
 * Ступінь без спроби лишається `not-attempted` — і саме тому висновок не
 * робиться, поки спроб мало. Мовчазне «нуль провалів» на трьох спробах було б
 * гіршим за відсутність відповіді.
 */
export function summariseRegisterSweep(
  profile: TuningProfile,
  observations: readonly RegisterObservation[],
): RegisterSweep {
  const byDegree = new Map(observations.map((item) => [item.degreeId, item]));

  const degrees = profile.notes.map((note): DegreeRegisterStatus => {
    const observation = byDegree.get(note.id);
    const targetHz = registerBreakHz(note.frequencyHz);
    if (!observation) {
      return {
        degreeId: note.id,
        label: note.label,
        fundamentalHz: note.frequencyHz,
        targetHz,
        verdict: 'not-attempted',
        centsOffTarget: null,
      };
    }
    const verdict = classifyRegisterAttempt(note.frequencyHz, observation.reachedHz, observation.holdMs);
    return {
      degreeId: note.id,
      label: note.label,
      fundamentalHz: note.frequencyHz,
      targetHz,
      verdict,
      centsOffTarget: verdict === 'not-attempted'
        ? null
        : centsBetween(observation.reachedHz, targetHz),
    };
  });

  const sustainedCount = degrees.filter((degree) => degree.verdict === 'sustained').length;
  const attemptedCount = degrees.filter((degree) => degree.verdict !== 'not-attempted').length;
  // Половина ступенів — це вже перелік, а не випадковість.
  const conclusive = attemptedCount >= Math.ceil(degrees.length / 2);

  const sentence = !conclusive
    ? `Спроб: ${attemptedCount} із ${degrees.length}. Замало для висновку про вентиль.`
    : sustainedCount === attemptedCount
      ? `Дванадцята тримається на всіх ${attemptedCount} перевірених ступенях. Вентиль не потрібен.`
      : `Дванадцята тримається на ${sustainedCount} з ${attemptedCount} перевірених ступенів. ` +
        'Решта — привід свердлити один малий вентиль, а не два отвори.';

  return { degrees, sustainedCount, attemptedCount, conclusive, sentence };
}
