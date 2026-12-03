export type PitchTraceScenario =
  | 'stable'
  | 'offset'
  | 'drift'
  | 'vibrato-slow'
  | 'vibrato-deep'
  | 'vibrato-fast'
  | 'glissando'
  | 'octave'
  | 'attack'
  | 'dropout'
  | 'harmonics'
  | 'noisy';

export interface PitchTraceScenarioDefinition {
  value: PitchTraceScenario;
  label: string;
  note: string;
}

export const PITCH_TRACE_SCENARIOS: PitchTraceScenarioDefinition[] = [
  { value: 'stable', label: 'Стабільна A4 · 440 Гц', note: 'Незмінна висота має дати одну радіальну лінію.' },
  { value: 'offset', label: 'Стабільна A4 · +5 cents', note: 'Той самий промінь, трохи зміщений від цільової мітки.' },
  { value: 'drift', label: 'Повільний дрейф інтонації', note: 'Висота повільно зростає від −18 до +18 cents.' },
  { value: 'vibrato-slow', label: 'Повільне вібрато · 4 Гц / ±12¢', note: 'Невелика хвилястість навколо середньої висоти.' },
  { value: 'vibrato-deep', label: 'Глибоке вібрато · 5,2 Гц / ±32¢', note: 'Більша ширина сліду; центр коливання лишається біля A4.' },
  { value: 'vibrato-fast', label: 'Швидке вібрато · 7,1 Гц / ±18¢', note: 'Частіші кутові коливання з меншою глибиною.' },
  { value: 'glissando', label: 'Глісандо · A4 → B4', note: 'Плавне переміщення кута без зміни октавного індексу.' },
  { value: 'octave', label: 'Стрибок октави · A4 → A5', note: 'Однаковий кут, інший octave index; слід має розірватися.' },
  { value: 'attack', label: 'Коротка атака', note: 'До стабілізації оцінки немає; історія починається лише з валідних вимірів.' },
  { value: 'dropout', label: 'Пауза / втрата сигналу', note: 'Після паузи не можна домальовувати міст через пропущені виміри.' },
  { value: 'harmonics', label: 'Багаті гармоніки · F₀ = 440 Гц', note: 'За правильної оцінки F₀ зміна обертонів не повинна рухати слід висоти.' },
  { value: 'noisy', label: 'Шум + короткий octave-slip', note: 'Імітація нестабільної оцінки; коротка помилка октави має створити розриви.' },
];

const A4 = 440;
const B4 = 493.8833012561241;
const A5 = 880;

function fromCents(cents: number): number {
  return A4 * 2 ** (cents / 1_200);
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
}

export function frequencyForPitchTraceScenario(
  scenario: PitchTraceScenario,
  timeSeconds: number,
): number | null {
  const t = Math.max(0, timeSeconds);
  switch (scenario) {
    case 'stable':
      return A4;
    case 'offset':
      return fromCents(5);
    case 'drift':
      return fromCents(-18 + 36 * clamp(t / 8, 0, 1));
    case 'vibrato-slow':
      return fromCents(12 * Math.sin(2 * Math.PI * 4 * t));
    case 'vibrato-deep':
      return fromCents(32 * Math.sin(2 * Math.PI * 5.2 * t));
    case 'vibrato-fast':
      return fromCents(18 * Math.sin(2 * Math.PI * 7.1 * t));
    case 'glissando':
      return A4 * (B4 / A4) ** clamp(t / 6, 0, 1);
    case 'octave':
      return t < 2.5 ? A4 : A5;
    case 'attack':
      if (t < 1.1) return null;
      if (t < 1.35) return fromCents(24 * (1 - (t - 1.1) / 0.25));
      return A4;
    case 'dropout': {
      const phase = t % 7;
      return phase > 2.1 && phase < 2.55 ? null : A4;
    }
    case 'harmonics':
      // The overtone balance is deliberately not encoded in a pitch-only history.
      return A4;
    case 'noisy': {
      const cents = 9 * Math.sin(2 * Math.PI * 2.9 * t) +
        6 * Math.sin(2 * Math.PI * 11.3 * t + 0.7);
      const octaveSlip = t % 6 > 3 && t % 6 < 3.24;
      return fromCents(cents) * (octaveSlip ? 2 : 1);
    }
  }
}
