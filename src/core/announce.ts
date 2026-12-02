/**
 * Коли озвучувати виміряну висоту, а коли мовчати.
 *
 * `#cents-value` має `aria-live="polite"` і оновлюється на кожен кадр — тобто
 * до шістдесяти разів на секунду. Для читача екрана це не «живий показ», а
 * безперервне бурмотіння: кожне оновлення стає чергою озвучення, і корисне
 * повідомлення тоне в ньому. Живий регіон, який кричить завжди, не повідомляє
 * нічого.
 *
 * Тому рішення про озвучення винесене сюди, у чисту функцію, і приймається за
 * змістом, а не за фактом оновлення:
 *
 * - змінилася цільова нота — сказати одразу, це головне;
 * - з'явилося або зникло попередження «поза профілем» — сказати одразу, це
 *   єдине, що вимагає дії;
 * - висота в межах цілі й стабільна — сказати один раз, а не щоразу.
 *
 * Пороги навмисно грубі: мета — не точність до цента, а «чи змінилося те, що
 * варто переказати вголос».
 */

/** Стан, який має значення для слухача, а не для графіки. */
export interface PitchAnnouncementState {
  /** Ідентифікатор активної цілі (нота профілю). */
  targetId: string;
  /** Чи виміряна висота поза межами профілю. */
  outOfProfile: boolean;
  /** Відхилення від цілі в центах; null, коли сигналу немає. */
  cents: number | null;
}

/** Що саме сказати; null означає «мовчати». */
export type PitchAnnouncement = string | null;

/** Смуга, у якій висота вважається «на місці» — приблизно як чує музикант. */
export const IN_TUNE_CENTS = 5;

/** Наскільки має змінитися відхилення, щоб про нього варто було сказати знову. */
export const ANNOUNCE_STEP_CENTS = 10;

const CENTS_FORMAT = new Intl.NumberFormat('uk-UA', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 1,
  signDisplay: 'exceptZero',
});

function formatCents(cents: number): string {
  return `${CENTS_FORMAT.format(cents)}¢`;
}

/**
 * Вирішити, чи є що сказати, і що саме.
 *
 * `previous` — стан, про який слухач уже знає. Перший виклик передає `null`:
 * тоді озвучується тільки те, що справді варте уваги, а не «Очікування
 * сигналу» на старті.
 */
export function pitchAnnouncement(
  previous: PitchAnnouncementState | null,
  next: PitchAnnouncementState,
): PitchAnnouncement {
  if (next.cents === null) {
    return null;
  }

  if (previous === null) {
    if (next.outOfProfile) {
      return `Поза профілем, найближча ціль ${formatCents(next.cents)}`;
    }
    return null;
  }

  if (next.targetId !== previous.targetId) {
    if (next.outOfProfile) {
      return `Поза профілем, найближча ціль ${formatCents(next.cents)}`;
    }
    return `Ціль змінена: ${formatCents(next.cents)}`;
  }

  if (next.outOfProfile !== previous.outOfProfile) {
    return next.outOfProfile
      ? `Поза профілем, найближча ціль ${formatCents(next.cents)}`
      : `У межах профілю, ${formatCents(next.cents)}`;
  }

  if (next.outOfProfile) {
    // Поза профілем значення коливається разом із сигналом; повторювати його
    // на кожні десять центів означало б знову залити слухача повідомленнями.
    return null;
  }

  const previousCents = previous.cents ?? Number.POSITIVE_INFINITY;
  const crossedInto = Math.abs(next.cents) <= IN_TUNE_CENTS && Math.abs(previousCents) > IN_TUNE_CENTS;
  if (crossedInto) {
    return 'На місці';
  }

  if (Math.abs(next.cents - previousCents) >= ANNOUNCE_STEP_CENTS) {
    return formatCents(next.cents);
  }

  return null;
}
