import type { ProfileDefinition, ProfileNoteDefinition, TuningProfile } from '../core/scale';
import { buildProfile } from '../core/scale';

export const DEFAULT_REFERENCE_A4_HZ = 432;
export const REFERENCE_PITCH_PRESETS = [415, 432, 440, 442] as const;

function note(
  id: string,
  degree: string,
  label: string,
  octave: number,
  numerator: number,
  denominator: number,
  context?: string,
  isAlternative = false,
): ProfileNoteDefinition {
  return {
    id,
    degree,
    label,
    octave,
    ratio: { numerator, denominator },
    ...(context ? { context } : {}),
    ...(isAlternative ? { isAlternative: true } : {}),
  };
}

const cMajorFiveLimit: ProfileDefinition = {
  id: 'c-major-5-limit',
  name: 'C-мажор · 5-limit JI',
  description:
    'Чистий C-мажор у 5-limit: терція 5:4, квінта 3:2. D4 має дві позиції — нижню 10/9 та верхню 9/8.',
  tonicLabel: 'C4',
  anchor: { numerator: 5, denominator: 3 },
  source:
    'Проєктний робочий профіль. Відношення — стандартні 5-limit інтервали; це не повна таблиця FaaR.',
  notes: [
    note('c4', 'I', 'C4', 4, 1, 1, 'Тоніка'),
    note('d4-low', 'II', 'D4 · нижня', 4, 10, 9, 'Малий цілий тон 10:9'),
    note('d4-high', 'II', 'D4 · верхня', 4, 9, 8, 'Великий цілий тон 9:8', true),
    note('e4', 'III', 'E4', 4, 5, 4, 'Чиста велика терція 5:4'),
    note('f4', 'IV', 'F4', 4, 4, 3, 'Чиста кварта 4:3'),
    note('g4', 'V', 'G4', 4, 3, 2, 'Чиста квінта 3:2'),
    note('a4', 'VI', 'A4', 4, 5, 3, 'Опорна нота: чиста велика секста 5:3'),
    note('b4', 'VII', 'B4', 4, 15, 8, 'Велика септима 15:8'),
    note('c5', 'I', 'C5', 5, 2, 1, 'Октава 2:1'),
  ],
};

const cMajorPythagorean: ProfileDefinition = {
  id: 'c-major-pythagorean',
  name: 'C-мажор · 3-limit (піфагорійський)',
  description:
    'Стрій, побудований лише ланцюгом чистих квінт 3:2. Терції тут піфагорійські (81/64), а не чисті 5:4.',
  tonicLabel: 'C4',
  anchor: { numerator: 27, denominator: 16 },
  source:
    'Класичний 3-limit стрій: C 1/1, D 9/8, E 81/64, F 4/3, G 3/2, A 27/16, B 243/128.',
  notes: [
    note('c4', 'I', 'C4', 4, 1, 1, 'Тоніка'),
    note('d4', 'II', 'D4', 4, 9, 8, 'Великий цілий тон 9:8'),
    note('e4', 'III', 'E4', 4, 81, 64, 'Піфагорійська терція 81:64 (+8¢ до 5:4)', true),
    note('f4', 'IV', 'F4', 4, 4, 3, 'Чиста кварта 4:3'),
    note('g4', 'V', 'G4', 4, 3, 2, 'Чиста квінта 3:2'),
    note('a4', 'VI', 'A4', 4, 27, 16, 'Опорна нота: піфагорійська секста 27:16'),
    note('b4', 'VII', 'B4', 4, 243, 128, 'Піфагорійська септима 243:128'),
    note('c5', 'I', 'C5', 5, 2, 1, 'Октава 2:1'),
  ],
};

const aMinorFiveLimit: ProfileDefinition = {
  id: 'a-minor-5-limit',
  name: 'A-мінор · 5-limit JI',
  description:
    'Та сама множина висот, що й у C-мажорі, але тональний центр — A3. Зручно чути різницю між ладами.',
  tonicLabel: 'A3',
  anchor: { numerator: 2, denominator: 1 },
  source:
    '5-limit A-мінор: A 1/1, B 9/8, C 6/5, D 4/3, E 3/2, F 8/5, G 9/5.',
  notes: [
    note('a3', 'I', 'A3', 3, 1, 1, 'Тоніка'),
    note('b3', 'II', 'B3', 3, 9, 8, 'Великий цілий тон 9:8'),
    note('c4', 'III', 'C4', 4, 6, 5, 'Мала терція 6:5'),
    note('d4', 'IV', 'D4', 4, 4, 3, 'Чиста кварта 4:3'),
    note('e4', 'V', 'E4', 4, 3, 2, 'Чиста квінта 3:2'),
    note('f4', 'VI', 'F4', 4, 8, 5, 'Мала секста 8:5'),
    note('g4', 'VII', 'G4', 4, 9, 5, 'Мала септима 9:5'),
    note('a4', 'I', 'A4', 4, 2, 1, 'Октава 2:1 · опорна A4'),
  ],
};

const cMajorSevenLimit: ProfileDefinition = {
  id: 'c-major-7-limit',
  name: 'C-мажор · 7-limit',
  description:
    '5-limit C-мажор із доданим гармонічним сьомим ступенем B♭ = 7/4: характерний «блюзовий» колорит.',
  tonicLabel: 'C4',
  anchor: { numerator: 5, denominator: 3 },
  source:
    'Розширення 5-limit профілю: 7-limit додає 7/4 (і, за потреби, 7/6 та 21/16). Тут — лише 7/4 як альтернатива.',
  notes: [
    note('c4', 'I', 'C4', 4, 1, 1, 'Тоніка'),
    note('d4-low', 'II', 'D4 · нижня', 4, 10, 9, 'Малий цілий тон 10:9'),
    note('d4-high', 'II', 'D4 · верхня', 4, 9, 8, 'Великий цілий тон 9:8', true),
    note('e4', 'III', 'E4', 4, 5, 4, 'Чиста велика терція 5:4'),
    note('f4', 'IV', 'F4', 4, 4, 3, 'Чиста кварта 4:3'),
    note('g4', 'V', 'G4', 4, 3, 2, 'Чиста квінта 3:2'),
    note('a4', 'VI', 'A4', 4, 5, 3, 'Опорна нота: чиста велика секста 5:3'),
    note('bb4', 'VII', 'B♭4 · 7/4', 4, 7, 4, 'Гармонічна септима 7:4', true),
    note('b4', 'VII', 'B4', 4, 15, 8, 'Велика септима 15:8'),
    note('c5', 'I', 'C5', 5, 2, 1, 'Октава 2:1'),
  ],
};

const cMajorFiveLimitChromatic: ProfileDefinition = {
  id: 'c-major-5-limit-chromatic',
  name: 'C-мажор · 5-limit, 12 ступенів',
  description:
    'Хроматичний 5-limit: усі дванадцять позицій, включно з півтонами. Альтернативи — 25/24, 9/8, 64/45, 16/9.',
  tonicLabel: 'C4',
  anchor: { numerator: 5, denominator: 3 },
  source:
    'Стандартний 5-limit хроматизм: 16/15, 6/5, 45/32, 8/5, 9/5; альтернативні півтони й тритони — окремі позиції.',
  notes: [
    note('c4', 'I', 'C4', 4, 1, 1, 'Тоніка'),
    note('cs4', '♯I', 'C♯4', 4, 16, 15, 'Малий півтон 16:15'),
    note('cs4-alt', '♯I', 'C♯4 · 25/24', 4, 25, 24, 'Великий півтон 25:24', true),
    note('d4-low', 'II', 'D4 · нижня', 4, 10, 9, 'Малий цілий тон 10:9'),
    note('d4-high', 'II', 'D4 · верхня', 4, 9, 8, 'Великий цілий тон 9:8', true),
    note('eb4', '♭III', 'E♭4', 4, 6, 5, 'Мала терція 6:5'),
    note('e4', 'III', 'E4', 4, 5, 4, 'Чиста велика терція 5:4'),
    note('f4', 'IV', 'F4', 4, 4, 3, 'Чиста кварта 4:3'),
    note('fs4', '♯IV', 'F♯4', 4, 45, 32, 'Тритон 45:32'),
    note('fs4-alt', '♯IV', 'F♯4 · 64/45', 4, 64, 45, 'Обернений тритон 64:45', true),
    note('g4', 'V', 'G4', 4, 3, 2, 'Чиста квінта 3:2'),
    note('ab4', '♭VI', 'A♭4', 4, 8, 5, 'Мала секста 8:5'),
    note('a4', 'VI', 'A4', 4, 5, 3, 'Опорна нота: чиста велика секста 5:3'),
    note('bb4', '♭VII', 'B♭4', 4, 9, 5, 'Мала септима 9:5'),
    note('bb4-alt', '♭VII', 'B♭4 · 16/9', 4, 16, 9, 'Піфагорійська мала септима 16:9', true),
    note('b4', 'VII', 'B4', 4, 15, 8, 'Велика септима 15:8'),
    note('c5', 'I', 'C5', 5, 2, 1, 'Октава 2:1'),
  ],
};

const aChromaticFiveLimit: ProfileDefinition = {
  id: 'a-chromatic-5-limit',
  name: 'A-мінор · 5-limit, 12 ступенів',
  description:
    'Хроматична таблиця від A3: натуральні ступені A-мінор, дієзи переважно +25/24. Інша енгармоніка, ніж у C-хроматиці.',
  tonicLabel: 'A3',
  anchor: { numerator: 2, denominator: 1 },
  source:
    'Таблиця docs/data/nat-tuning-table.csv: 12 позицій × 10 октав від A0 = 27 Гц; A4 = 432 Гц.',
  notes: [
    note('a3', 'I', 'A3', 3, 1, 1, 'Тоніка'),
    note('as3', '♯I', 'A♯3', 3, 25, 24, 'Хроматичний півтон 25:24'),
    note('b3', 'II', 'B3', 3, 9, 8, 'Великий цілий тон 9:8'),
    note('c4', '♭III', 'C4', 4, 6, 5, 'Мала терція 6:5'),
    note('cs4', 'III', 'C♯4', 4, 5, 4, 'Велика терція 5:4'),
    note('d4', 'IV', 'D4', 4, 4, 3, 'Чиста кварта 4:3'),
    note('ds4', '♯IV', 'D♯4', 4, 45, 32, 'Тритон 45:32'),
    note('e4', 'V', 'E4', 4, 3, 2, 'Чиста квінта 3:2'),
    note('f4', '♭VI', 'F4', 4, 8, 5, 'Мала секста 8:5'),
    note('fs4', 'VI', 'F♯4', 4, 5, 3, 'Велика секста 5:3'),
    note('g4', '♭VII', 'G4', 4, 9, 5, 'Мала септима 9:5'),
    note('gs4', 'VII', 'G♯4', 4, 15, 8, 'Велика септима 15:8'),
    note('a4', 'I', 'A4', 4, 2, 1, 'Октава 2:1 · опорна A4'),
  ],
};

export const profileDefinitions: ProfileDefinition[] = [
  cMajorFiveLimit,
  cMajorFiveLimitChromatic,
  aChromaticFiveLimit,
  cMajorPythagorean,
  aMinorFiveLimit,
  cMajorSevenLimit,
];

/** Build every profile for one reference pitch. */
export function buildProfiles(referenceA4Hz: number): TuningProfile[] {
  return profileDefinitions.map((definition) => buildProfile(definition, referenceA4Hz));
}

export function buildProfilesById(referenceA4Hz: number): Map<string, TuningProfile> {
  return new Map(buildProfiles(referenceA4Hz).map((profile) => [profile.id, profile]));
}

export const DEFAULT_PROFILE_ID = cMajorFiveLimit.id;
