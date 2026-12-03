/**
 * Тестові сигнали для перевірки кругових візуалізацій.
 *
 * Десять сценаріїв із завдання, синтезовані тут, а не записані з мікрофона:
 * так їх можна відтворити в тесті побайтово й порівняти два прототипи на
 * однаковому вході.
 *
 * Сигнали навмисно не «ідеальні»: у кожному є те, на чому ламаються наївні
 * візуалізації — пауза, стрибок, шум, гармоніки.
 */

export type TestScenario =
  | 'stable-sine'
  | 'stable-plus-5-cents'
  | 'slow-drift'
  | 'vibrato'
  | 'glissando'
  | 'octave-jump'
  | 'short-attack'
  | 'silence'
  | 'harmonic-rich'
  | 'noisy';

export interface SignalOptions {
  sampleRate?: number;
  seconds?: number;
  frequencyHz?: number;
  /** Глибина вібрато, центів. */
  vibratoCents?: number;
  /** Швидкість вібрато, герц. */
  vibratoRateHz?: number;
  /** Відношення сигнал/шум для `noisy`, у дБ. */
  snrDb?: number;
}

const DEFAULTS = {
  sampleRate: 48_000,
  seconds: 1,
  frequencyHz: 440,
  vibratoCents: 30,
  vibratoRateHz: 5,
  snrDb: 10,
};

/**
 * Детермінований псевдошум.
 *
 * `Math.random()` зробив би тести невідтворюваними: той самий сценарій дав би
 * інший результат на кожному прогоні, і падіння не можна було б повторити.
 */
function pseudoNoise(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1_664_525 + 1_013_904_223) >>> 0;
    return (state / 0x1_0000_0000) * 2 - 1;
  };
}

function centsToRatio(cents: number): number {
  return 2 ** (cents / 1200);
}

export function generateTestSignal(
  scenario: TestScenario,
  options: SignalOptions = {},
): Float32Array {
  const { sampleRate, seconds, frequencyHz, vibratoCents, vibratoRateHz, snrDb } = {
    ...DEFAULTS,
    ...options,
  };
  const length = Math.round(sampleRate * seconds);
  const samples = new Float32Array(length);
  const noise = pseudoNoise(0x5eed);

  const phaseOf = (index: number, ratio: number): number =>
    2 * Math.PI * frequencyHz * ratio * (index / sampleRate);

  switch (scenario) {
    case 'stable-sine':
      for (let i = 0; i < length; i += 1) {
        samples[i] = 0.8 * Math.sin(phaseOf(i, 1));
      }
      break;

    case 'stable-plus-5-cents': {
      const ratio = centsToRatio(5);
      for (let i = 0; i < length; i += 1) {
        samples[i] = 0.8 * Math.sin(phaseOf(i, ratio));
      }
      break;
    }

    case 'slow-drift': {
      // Півтон за секунду: повільно настільки, щоб фазове захоплення ще
      // трималося, але вже помітно «розмазувало» один період.
      let phase = 0;
      for (let i = 0; i < length; i += 1) {
        const ratio = centsToRatio(-50 * (i / length));
        phase += (2 * Math.PI * frequencyHz * ratio) / sampleRate;
        samples[i] = 0.8 * Math.sin(phase);
      }
      break;
    }

    case 'vibrato': {
      let phase = 0;
      for (let i = 0; i < length; i += 1) {
        const t = i / sampleRate;
        const cents = vibratoCents * Math.sin(2 * Math.PI * vibratoRateHz * t);
        phase += (2 * Math.PI * frequencyHz * centsToRatio(cents)) / sampleRate;
        samples[i] = 0.8 * Math.sin(phase);
      }
      break;
    }

    case 'glissando': {
      // Від 220 до 440 Гц за секунду: плавний перехід між двома нотами.
      let phase = 0;
      for (let i = 0; i < length; i += 1) {
        const t = i / length;
        const hz = frequencyHz * 0.5 * (1 + t);
        phase += (2 * Math.PI * hz) / sampleRate;
        samples[i] = 0.8 * Math.sin(phase);
      }
      break;
    }

    case 'octave-jump': {
      const half = Math.floor(length / 2);
      for (let i = 0; i < length; i += 1) {
        const hz = i < half ? frequencyHz : frequencyHz * 2;
        samples[i] = 0.8 * Math.sin(2 * Math.PI * hz * (i / sampleRate));
      }
      break;
    }

    case 'short-attack': {
      // 60 мс звуку з різкою атакою, далі тиша.
      const sounding = Math.round(sampleRate * 0.06);
      for (let i = 0; i < Math.min(sounding, length); i += 1) {
        const envelope = Math.min(1, i / (sampleRate * 0.002));
        samples[i] = 0.9 * envelope * Math.sin(phaseOf(i, 1));
      }
      break;
    }

    case 'silence':
      break;

    case 'harmonic-rich': {
      // Сопілка або саксофон: основна плюс кілька гармонік із власними
      // амплітудами. Висота та сама, форма — інша.
      const partials: Array<[number, number]> = [
        [1, 0.55], [2, 0.35], [3, 0.28], [4, 0.16], [5, 0.12], [7, 0.05],
      ];
      for (let i = 0; i < length; i += 1) {
        let value = 0;
        for (const [n, amplitude] of partials) {
          value += amplitude * Math.sin(phaseOf(i, 1) * n);
        }
        samples[i] = 0.7 * value;
      }
      break;
    }

    case 'noisy': {
      const signalRms = 0.8 / Math.SQRT2;
      const noiseRms = signalRms / 10 ** (snrDb / 20);
      for (let i = 0; i < length; i += 1) {
        samples[i] = 0.8 * Math.sin(phaseOf(i, 1)) + noiseRms * noise() * 3;
      }
      break;
    }
  }

  return samples;
}

export const TEST_SCENARIOS: readonly TestScenario[] = [
  'stable-sine', 'stable-plus-5-cents', 'slow-drift', 'vibrato', 'glissando',
  'octave-jump', 'short-attack', 'silence', 'harmonic-rich', 'noisy',
];
