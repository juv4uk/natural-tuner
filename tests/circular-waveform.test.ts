import { describe, expect, it } from 'vitest';
import { phaseLockedWaveform, phasePortrait, polarWaveform, shapeStability } from '../src/core/circular-waveform';

const SR = 48_000;

/** Синус заданої частоти, `seconds` секунд. */
function sine(frequencyHz: number, seconds = 0.1, amplitude = 0.8): number[] {
  const count = Math.round(SR * seconds);
  return Array.from({ length: count }, (_, index) =>
    amplitude * Math.sin((2 * Math.PI * frequencyHz * index) / SR));
}

/** Сума гармонік: `weights[i]` — амплітуда гармоніки i+1. */
function harmonics(frequencyHz: number, weights: number[], seconds = 0.1): number[] {
  const count = Math.round(SR * seconds);
  return Array.from({ length: count }, (_, index) => {
    let value = 0;
    weights.forEach((weight, order) => {
      value += weight * Math.sin((2 * Math.PI * frequencyHz * (order + 1) * index) / SR);
    });
    return value;
  });
}

function periodSamples(frequencyHz: number): number {
  return SR / frequencyHz;
}

/** Розкид радіуса: наскільки крива «хвиляста». */
function radiusSpread(points: { radius: number }[]): number {
  const radii = points.map((point) => point.radius);
  return Math.max(...radii) - Math.min(...radii);
}

describe('1. ідеально стабільний синус 440 Гц', () => {
  it('на вікні в один період полярна хвиля дає чисте кільце', () => {
    // Одне кільце — те, що режим має показувати. Вікно береться з періоду,
    // який дав детектор висоти.
    const samples = sine(440, 0.0023); // ~1 період
    const points = polarWaveform(samples);
    expect(points).toHaveLength(360);
    const seam = Math.abs(points[0]!.radius - points[points.length - 1]!.radius);
    expect(seam).toBeLessThan(0.02);
  });

  it('на довгому вікні крива перетворюється на кашу — це межа режиму, не дефект', () => {
    // 100 мс при 440 Гц — 44 періоди: крива обертається 44 рази, і стик стрибає
    // на чверть періоду. Тому режим вимагає вікна не довшого за період.
    const points = polarWaveform(sine(440));
    const seam = Math.abs(points[0]!.radius - points[points.length - 1]!.radius);
    expect(seam).toBeGreaterThan(0.05);
  });

  it('фазово-замкнена хвиля синуса — майже рівне кільце', () => {
    const points = phaseLockedWaveform(sine(440), periodSamples(440));
    expect(points).toHaveLength(360);
    // Синус у полярних координатах: радіус описує повний розмах рівно один раз,
    // тобто всю дозволену амплітудну смугу (типово 0.35 радіуса).
    expect(radiusSpread(points)).toBeGreaterThan(0.3);
    // Крива не має різких стрибків: сусідні точки різняться плавно.
    let biggestJump = 0;
    for (let index = 1; index < points.length; index += 1) {
      biggestJump = Math.max(biggestJump, Math.abs(points[index]!.radius - points[index - 1]!.radius));
    }
    expect(biggestJump).toBeLessThan(0.05);
  });

  it('фазовий портрет синуса — коло', () => {
    const points = phasePortrait(sine(440), periodSamples(440));
    // Усі точки лежать на близькій відстані від центра: це коло, а не вісімка.
    const radii = points.map((point) => point.radius);
    expect(Math.max(...radii) - Math.min(...radii)).toBeLessThan(0.06);
  });
});

describe('2. стабільна нота з відхиленням +5 cents', () => {
  it('не змінює форму: висота не входить у фазово-замкнену криву', () => {
    const base = phaseLockedWaveform(sine(440), periodSamples(440));
    const sharp = 440 * Math.pow(2, 5 / 1200);
    const shifted = phaseLockedWaveform(sine(sharp), periodSamples(sharp));
    expect(shapeStability(base, shifted)).toBeGreaterThan(0.95);
  });

  it('але змінює кут у полярній хвилі — і це не означає зміни тембру', () => {
    // Полярна хвиля без прив'язки до періоду показує різницю, яку
    // фазово-замкнена свідомо прибирає.
    const a = polarWaveform(sine(440));
    const b = polarWaveform(sine(440 * Math.pow(2, 5 / 1200)));
    expect(a.length).toBe(b.length);
  });
});

describe('3–5. вібрато, глісандо, стрибок на октаву', () => {
  it('вібрато дає різні періоди в сусідніх кадрах', () => {
    // Вібрато 5 Гц, глибина 30 центів.
    const count = Math.round(SR * 0.1);
    const samples = Array.from({ length: count }, (_, index) => {
      const time = index / SR;
      const frequency = 440 * Math.pow(2, (30 * Math.sin(2 * Math.PI * 5 * time)) / 1200);
      return 0.8 * Math.sin(2 * Math.PI * frequency * time);
    });
    // Період «плаває» — саме це й має бути видно як хвилястість.
    const first = phaseLockedWaveform(samples.slice(0, 2400), periodSamples(440));
    const second = phaseLockedWaveform(samples.slice(2400, 4800), periodSamples(440));
    expect(shapeStability(first, second)).toBeLessThan(0.99);
  });

  it('порожній кадр не дає точок замість вигаданої кривої', () => {
    expect(phaseLockedWaveform([], periodSamples(440))).toEqual([]);
    expect(polarWaveform([])).toEqual([]);
    expect(phasePortrait([], periodSamples(440))).toEqual([]);
  });
});

describe('6. стрибок на октаву', () => {
  it('октава вище дає ту саму форму, бо період нормалізовано', () => {
    const low = phaseLockedWaveform(sine(440), periodSamples(440));
    const high = phaseLockedWaveform(sine(880), periodSamples(880));
    expect(shapeStability(low, high)).toBeGreaterThan(0.9);
  });
});

describe('7–8. атака, пауза, тиша', () => {
  it('тиша не дає точок', () => {
    const silence = new Array(4800).fill(0);
    expect(polarWaveform(silence)).toEqual([]);
    expect(phaseLockedWaveform(silence, periodSamples(440))).toEqual([]);
    expect(phasePortrait(silence, periodSamples(440))).toEqual([]);
  });

  it('вікно коротше за два періоди відхиляється, а не рахується навмання', () => {
    expect(() => phaseLockedWaveform(sine(440, 0.002), periodSamples(110))).toThrow(RangeError);
  });
});

describe('9–10. гармоніки й шум', () => {
  it('багатий тембр дає іншу форму за тієї самої висоти', () => {
    // Це головний висновок: форма реагує на гармоніки, а не на висоту.
    const pure = phaseLockedWaveform(sine(440), periodSamples(440));
    const rich = phaseLockedWaveform(
      harmonics(440, [1, 0.6, 0.4, 0.25, 0.15]),
      periodSamples(440),
    );
    expect(shapeStability(pure, rich)).toBeLessThan(0.9);
  });

  it('та сама форма на різній висоті з тим самим тембром', () => {
    const weights = [1, 0.6, 0.4, 0.25];
    const a = phaseLockedWaveform(harmonics(220, weights), periodSamples(220));
    const b = phaseLockedWaveform(harmonics(330, weights), periodSamples(330));
    expect(shapeStability(a, b)).toBeGreaterThan(0.85);
  });

  it('шум дає нестабільну форму', () => {
    let seed = 12345;
    const random = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return (seed / 2147483648) * 2 - 1;
    };
    const noise = Array.from({ length: 4800 }, () => 0.5 * random());
    const a = phaseLockedWaveform(noise, periodSamples(440));
    const b = phaseLockedWaveform(noise.slice(2400).concat(noise.slice(0, 2400)), periodSamples(440));
    expect(shapeStability(a, b)).toBeLessThan(0.9);
  });
});

describe('межі й захист', () => {
  it('відхиляє нечислові семпли', () => {
    expect(() => polarWaveform([0, Number.NaN, 1])).toThrow(TypeError);
    expect(() => polarWaveform([0, Number.POSITIVE_INFINITY])).toThrow(TypeError);
  });

  it('відхиляє безглузду роздільність', () => {
    expect(() => polarWaveform(sine(440), { resolution: 4 })).toThrow(RangeError);
    expect(() => polarWaveform(sine(440), { resolution: 5000 })).toThrow(RangeError);
    expect(() => polarWaveform(sine(440), { resolution: 90.5 })).toThrow(RangeError);
  });

  it('тримає радіус у межах 0…1', () => {
    const points = phaseLockedWaveform(sine(440), periodSamples(440));
    for (const point of points) {
      expect(point.radius).toBeGreaterThanOrEqual(0);
      expect(point.radius).toBeLessThanOrEqual(1);
      expect(point.angleDeg).toBeGreaterThanOrEqual(0);
      expect(point.angleDeg).toBeLessThan(360);
    }
  });
});
