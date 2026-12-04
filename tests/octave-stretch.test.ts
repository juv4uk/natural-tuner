import { describe, expect, it } from 'vitest';
import {
  freeFreeBarPartials,
  harmonicPartials,
  inharmonicityForStretch,
  nearestOctaveCoincidence,
  predictedOctaveStretchCents,
  stiffStringPartials,
} from '../src/core/octave-stretch';
import { GAMELAN_OCTAVE } from '../src/data/measured-tunings';

/**
 * Гіпотеза «негармонічні партикули пояснюють розтягнуту октаву гамелану»
 * перевіряється тут — і не підтверджується.
 */
describe('гармонічний спектр не дає розтягу', () => {
  it('зіставлення партикул дає рівно 2,000', () => {
    const hit = nearestOctaveCoincidence(harmonicPartials(8))!;
    expect(hit.ratio).toBeCloseTo(2, 12);
    expect(predictedOctaveStretchCents(harmonicPartials(8))).toBeCloseTo(0, 9);
  });
});

describe('вільний брус дає СТИСНУТУ октаву — протилежний знак', () => {
  it('найближчий збіг — 49/25 = 1,96, тобто −35 центів', () => {
    const hit = nearestOctaveCoincidence(freeFreeBarPartials(4))!;
    expect(hit.ratio).toBeCloseTo(1.96, 6);
    expect(hit.cents).toBeCloseTo(1165, 0);
    expect(predictedOctaveStretchCents(freeFreeBarPartials(4))).toBeCloseTo(-35, 0);
  });

  it('передбачення бруса й вимірювання мають різні знаки', () => {
    const predicted = predictedOctaveStretchCents(freeFreeBarPartials(4))!;
    const measuredStretch = GAMELAN_OCTAVE.maxCents - 1200;
    expect(predicted).toBeLessThan(0);
    expect(measuredStretch).toBeGreaterThan(0);
  });
});

describe('струна дає замалий розтяг', () => {
  it('B = 10⁻³ дає лише близько +2,6 цента', () => {
    const stretch = predictedOctaveStretchCents(stiffStringPartials(1e-3))!;
    expect(stretch).toBeGreaterThan(2);
    expect(stretch).toBeLessThan(3);
  });

  it('виміряні +31 цент у десять разів більші', () => {
    const stretch = predictedOctaveStretchCents(stiffStringPartials(1e-3))!;
    expect((GAMELAN_OCTAVE.maxCents - 1200) / stretch).toBeGreaterThan(10);
  });
});

describe('скільки негармонічності треба для виміряного розтягу', () => {
  it('для +31 цента потрібен B ≈ 0,0123', () => {
    expect(inharmonicityForStretch(31)).toBeCloseTo(0.0123, 3);
  });

  it('це у понад десять разів більше за верхню межу фортепіано', () => {
    // Фортепіано: B порядку 10⁻⁴…10⁻³.
    expect(inharmonicityForStretch(31)).toBeGreaterThan(0.001 * 10);
  });

  it('обернена функція узгоджена з прямою моделлю', () => {
    const stretch = predictedOctaveStretchCents(stiffStringPartials(inharmonicityForStretch(20)))!;
    expect(stretch).toBeCloseTo(20, 0);
  });
});

describe('межі моделі', () => {
  it('відкидає від’ємну негармонічність', () => {
    expect(() => stiffStringPartials(-0.001)).toThrow(RangeError);
  });

  it('не знаходить збігу, коли допуск вузький', () => {
    expect(nearestOctaveCoincidence(freeFreeBarPartials(4), 0.01)).toBeNull();
  });
});
