import type { TuningNote, TuningProfile } from '../core/ratios';
import { ratioToFrequency } from '../core/ratios';

const tonicFrequencyHz = 259.2;

function note(
  id: string,
  degree: string,
  label: string,
  octave: number,
  numerator: number,
  denominator: number,
  context?: string,
  isAlternative = false,
): TuningNote {
  const ratio = { numerator, denominator };
  return {
    id,
    degree,
    label,
    octave,
    ratio,
    frequencyHz: ratioToFrequency(tonicFrequencyHz, ratio),
    ...(context ? { context } : {}),
    ...(isAlternative ? { isAlternative: true } : {}),
  };
}

export const cMajorFiveLimit: TuningProfile = {
  id: 'c-major-5-limit',
  name: 'C-мажор · 5-limit JI',
  description:
    'Робочий профіль Natural Tuner: C4 = 259,2 Гц. D4 = 10/9 є обраною нижньою позицією; 9/8 доступне як альтернатива.',
  tonicLabel: 'C4',
  tonicFrequencyHz,
  referenceLabel: 'A4',
  referenceFrequencyHz: 432,
  notes: [
    note('c4', 'I', 'C4', 4, 1, 1, 'Тоніка'),
    note('d4-low', 'II', 'D4 · нижня', 4, 10, 9, 'Малий цілий тон 10:9'),
    note('d4-high', 'II', 'D4 · верхня', 4, 9, 8, 'Великий цілий тон 9:8', true),
    note('e4', 'III', 'E4', 4, 5, 4, 'Чиста велика терція 5:4'),
    note('f4', 'IV', 'F4', 4, 4, 3, 'Чиста кварта 4:3'),
    note('g4', 'V', 'G4', 4, 3, 2, 'Чиста квінта 3:2'),
    note('a4', 'VI', 'A4', 4, 5, 3, 'Опорна частота 432 Гц'),
    note('b4', 'VII', 'B4', 4, 15, 8, 'Велика септима 15:8'),
    note('c5', 'I', 'C5', 5, 2, 1, 'Октава 2:1'),
  ],
};

export const tuningProfiles: TuningProfile[] = [cMajorFiveLimit];
