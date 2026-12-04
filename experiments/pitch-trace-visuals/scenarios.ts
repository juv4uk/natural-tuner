export type PitchTraceScenario =
  | 'stable-440'
  | 'stable-plus-5c'
  | 'slow-drift'
  | 'vibrato-shallow'
  | 'vibrato-wide'
  | 'vibrato-extra-slow'
  | 'vibrato-extra-fast'
  | 'glissando'
  | 'octave-jump'
  | 'transient-attack'
  | 'dropout'
  | 'harmonic-rich-stable-f0'
  | 'noisy-tracking';

export interface PitchTraceScenarioDefinition {
  value: PitchTraceScenario;
  label: string;
  note: string;
  durationMs: number;
}

export const PITCH_TRACE_SCENARIOS: PitchTraceScenarioDefinition[] = [
  { value: 'stable-440', label: 'Стабільна A4 · 440 Гц', note: 'Незмінна висота має дати одну радіальну лінію.', durationMs: 3_000 },
  { value: 'stable-plus-5c', label: 'Стабільна нота · +5 cents', note: 'Той самий промінь, трохи зміщений від цільової мітки.', durationMs: 3_000 },
  { value: 'slow-drift', label: 'Повільний дрейф · +10¢/с', note: 'Невеликий монотонний рух строю, який не слід плутати з вібрато.', durationMs: 3_000 },
  { value: 'vibrato-shallow', label: 'Вібрато · 4,5 Гц / ±12¢', note: 'Неглибока хвилястість навколо середньої висоти.', durationMs: 4_000 },
  { value: 'vibrato-wide', label: 'Вібрато · 6 Гц / ±25¢', note: 'Глибше та швидше вібрато з ширшим кутовим слідом.', durationMs: 3_000 },
  { value: 'vibrato-extra-slow', label: 'Додатково · 3,5 Гц / ±8¢', note: 'Повільне й неглибоке вібрато для порівняння чутливості.', durationMs: 3_000 },
  { value: 'vibrato-extra-fast', label: 'Додатково · 7,1 Гц / ±18¢', note: 'Швидше вібрато середньої глибини; перевіряє злиття точок.', durationMs: 3_000 },
  { value: 'glissando', label: 'Глісандо · −50 → +50¢', note: 'Плавне кутове переміщення на 100 cents навколо A4.', durationMs: 3_000 },
  { value: 'octave-jump', label: 'Стрибок октави · A4 → A5', note: 'Однаковий кут, інший octave index; слід має розірватися.', durationMs: 3_000 },
  { value: 'transient-attack', label: 'Коротка атака · 150 мс', note: 'Короткий 150мс звук від різкої атаки; після його завершення нових оцінок висоти немає.', durationMs: 3_000 },
  { value: 'dropout', label: 'Пауза / втрата сигналу', note: 'Півсекунди тиші створює розрив, а не намальований міст.', durationMs: 3_000 },
  { value: 'harmonic-rich-stable-f0', label: 'Багатий тембр · стала F0', note: 'Спектральний баланс не має змінювати слід, якщо F0 лишається сталою.', durationMs: 3_000 },
  { value: 'noisy-tracking', label: 'Шумний оцінювач', note: 'Нерегулярна інтонаційна оцінка має давати нерівну траєкторію, не маскуючись.', durationMs: 3_000 },
];

const A4 = 440;
const A5 = 880;

function fromCents(cents: number): number {
  return A4 * 2 ** (cents / 1_200);
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
}

/**
 * Deterministic pitch-only signal definitions aligned with the canonical
 * scenario contract proposed in issue #253 and implemented by Agent 3.
 * A null value means that no valid pitch estimate is available at that time.
 */
export function frequencyForPitchTraceScenario(
  scenario: PitchTraceScenario,
  timeSeconds: number,
): number | null {
  const t = Math.max(0, timeSeconds);
  const tMs = t * 1_000;

  switch (scenario) {
    case 'stable-440':
      return A4;
    case 'stable-plus-5c':
      return fromCents(5);
    case 'slow-drift':
      return fromCents((tMs / 1_000) * 10);
    case 'vibrato-shallow':
      return fromCents(12 * Math.sin((2 * Math.PI * 4.5 * tMs) / 1_000));
    case 'vibrato-wide':
      return fromCents(25 * Math.sin((2 * Math.PI * 6 * tMs) / 1_000));
    case 'vibrato-extra-slow':
      return fromCents(8 * Math.sin(2 * Math.PI * 3.5 * t));
    case 'vibrato-extra-fast':
      return fromCents(18 * Math.sin(2 * Math.PI * 7.1 * t));
    case 'glissando':
      return fromCents(-50 + 100 * clamp(tMs / 3_000, 0, 1));
    case 'octave-jump':
      return tMs < 1_500 ? A4 : A5;
    case 'transient-attack':
      return tMs <= 150 ? A4 : null;
    case 'dropout':
      return tMs >= 1_200 && tMs < 1_700 ? null : A4;
    case 'harmonic-rich-stable-f0':
      // The fundamental remains fixed (2 cents above target); only the
      // overtone balance would change in the separate PCM/spectrum experiment.
      return fromCents(2);
    case 'noisy-tracking': {
      const pseudoRandom = Math.sin(tMs * 12.9898) * 43_758.5453;
      const unit = pseudoRandom - Math.floor(pseudoRandom);
      return fromCents(unit * 70 - 35);
    }
  }
}
