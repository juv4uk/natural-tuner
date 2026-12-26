import { formatCents } from './cents';
import type { OrnamentPhase } from './ornament';

/**
 * Табличний опис фаз траєкторії — те, чого не видно на графіку.
 *
 * Графік показує **форму**: де гліс, де стояння, де пропуск. Але музикант хоче
 * ще й число: скільки тривав перехід, на скільки центів, з якою швидкістю. Без
 * цього «крута ділянка» лишається враженням, а не виміром.
 *
 * Форматування винесене з інтерфейсу, щоб його можна було перевірити без DOM, і
 * щоб правила були в одному місці: пропуск не має швидкості, стояння не має
 * інтервалу, а знак швидкості мусить збігатися з напрямком.
 */

export interface PhaseRow {
  /** Що це за фаза, по-людськи. */
  label: string;
  /** Тривалість, уже відформатована. */
  duration: string;
  /** Зміна висоти за фазу; для пропуску й стояння — прочерк. */
  interval: string;
  /** Середня швидкість; для пропуску й стояння — прочерк. */
  rate: string;
  /** Напрямок руху; для пропуску — прочерк. */
  direction: string;
  /** Сира фаза, щоб інтерфейс міг додати підсвітку чи підпис. */
  phase: OrnamentPhase;
}

const DASH = '—';

function formatMs(durationMs: number): string {
  if (!Number.isFinite(durationMs)) return DASH;
  // Одиницю вибираємо після округлення: 999.5 мс — це вже «1.00 с», а не «1000 мс».
  if (Math.round(durationMs) < 1000) return `${Math.round(durationMs)} мс`;
  return `${(durationMs / 1000).toFixed(2)} с`;
}

function formatRate(centsPerSecond: number): string {
  const sign = centsPerSecond > 0 ? '+' : '';
  return `${sign}${Math.round(centsPerSecond)} ¢/с`;
}

const DIRECTION_LABEL: Record<'ascending' | 'descending' | 'stationary', string> = {
  ascending: 'вгору',
  descending: 'вниз',
  stationary: 'на місці',
};

/**
 * Один рядок на фазу, у тому ж порядку, що й на графіку.
 *
 * Пропуск **не** отримує ні інтервалу, ні швидкості: у ньому нічого не
 * виміряно. Поставити туди нуль означало б сказати «висота не змінилася», а це
 * твердження про дані, яких немає.
 */
export function describePhases(phases: readonly OrnamentPhase[]): PhaseRow[] {
  return phases.map((phase) => {
    if (phase.kind === 'gap') {
      return {
        label: 'пропуск',
        duration: formatMs(phase.durationMs),
        interval: DASH,
        rate: DASH,
        direction: DASH,
        phase,
      };
    }
    if (phase.kind === 'hold') {
      return {
        label: 'стояння',
        duration: formatMs(phase.durationMs),
        interval: DASH,
        rate: DASH,
        direction: DIRECTION_LABEL.stationary,
        phase,
      };
    }
    return {
      label: 'глісандо',
      duration: formatMs(phase.durationMs),
      interval: formatCents(phase.intervalCents),
      rate: phase.meanRateCentsPerSecond === null ? DASH : formatRate(phase.meanRateCentsPerSecond),
      direction: phase.direction === null ? DASH : DIRECTION_LABEL[phase.direction],
      phase,
    };
  });
}
