import type { HoldRingState, HoldVerdict } from './visual-modes';

export const HOLD_RING_RADIUS = 168;

export interface HoldRingPresentation {
  fraction: number;
  percent: number;
  circumference: number;
  dashArray: string;
  verdictClass: string;
  statusText: string;
  accessibleLabel: string;
}

const VERDICT_LABEL: Record<HoldVerdict, string> = {
  silent: 'Немає сигналу',
  warming: 'Накопичуємо історію',
  off: 'Поза допуском',
  wobbling: 'Нестабільно',
  holding: 'Тримається',
};

/**
 * Convert the time-weighted hold-ring result into a stable SVG and text contract.
 *
 * The percentage is also shown in text, so the arc colour is never the only
 * way to understand whether the note is being held.
 */
export function holdRingPresentation(
  state: HoldRingState,
  toleranceCents = 10,
  radius = HOLD_RING_RADIUS,
): HoldRingPresentation {
  if (!Number.isFinite(toleranceCents) || toleranceCents <= 0) {
    throw new RangeError('toleranceCents must be a finite positive number.');
  }
  if (!Number.isFinite(radius) || radius <= 0) {
    throw new RangeError('radius must be a finite positive number.');
  }

  const fraction = Number.isFinite(state.inTuneFraction)
    ? Math.max(0, Math.min(1, state.inTuneFraction))
    : 0;
  const percent = Math.round(fraction * 100);
  const circumference = 2 * Math.PI * radius;
  const dashLength = circumference * fraction;
  const label = VERDICT_LABEL[state.verdict];
  const statusText = `${label} · ${percent}% часу в допуску ±${toleranceCents}¢`;

  return {
    fraction,
    percent,
    circumference,
    dashArray: `${dashLength.toFixed(2)} ${circumference.toFixed(2)}`,
    verdictClass: `hold-ring--${state.verdict}`,
    statusText,
    accessibleLabel: `Кільце утримання: ${statusText}.`,
  };
}
