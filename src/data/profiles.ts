import type {
  BuildProfileOptions,
  ProfileDefinition,
  ProfileNoteDefinition,
  TuningProfile,
} from '../core/scale';
import { buildProfile } from '../core/scale';
import { ragaProfiles } from './ragas';
import { indianProfileDefinitions } from './indian';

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
    note('e4', 'III', 'E4', 4, 81, 64, 'Піфагорійська терція 81:64 (+8¢ до 5:4)'),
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
    'Стандартний 5-limit хроматизм: 16/15 (D♭), 6/5, 45/32, 8/5, 9/5; альтернативні півтони й тритони — окремі позиції. 16/15 — діатонічний півтон (D♭), 25/24 — хроматичний (C♯); це різні висоти.',
  notes: [
    note('c4', 'I', 'C4', 4, 1, 1, 'Тоніка'),
    // 16/15 and 25/24 are different pitches, so they cannot share one name.
    // 16/15 above C is a diatonic semitone — D♭; 25/24 is the chromatic semitone
    // — C♯ proper. The profile used to label both "C♯4", which is why a player
    // selecting that step got 276.48 Hz while the name promised a C♯.
    note('cs4', '♯I', 'D♭4', 4, 16, 15, 'Діатонічний півтон 16:15 (D♭), не C♯'),
    note('cs4-alt', '♯I', 'C♯4', 4, 25, 24, 'Хроматичний півтон 25:24 — власне C♯', true),
    note('d4-low', 'II', 'D4 · нижня', 4, 10, 9, 'Малий цілий тон 10:9'),
    note('d4-high', 'II', 'D4 · верхня', 4, 9, 8, 'Великий цілий тон 9:8', true),
    note('eb4', '♭III', 'E♭4', 4, 6, 5, 'Мала терція 6:5'),
    note('e4', 'III', 'E4', 4, 5, 4, 'Чиста велика терція 5:4'),
    note('f4', 'IV', 'F4', 4, 4, 3, 'Чиста кварта 4:3'),
    note('fs4', '♯IV', 'F♯4', 4, 45, 32, 'Тритон 45:32'),
    note('fs4-alt', '♯IV', 'G♭4', 4, 64, 45, 'Зменшена квінта 64/45 (G♭), не F♯: різниця 19.55¢', true),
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
  name: 'A-стартова хроматична таблиця · 5-limit',
  description:
    '12 хроматичних позицій, записаних від A3 як початкової ноти та бази раціональних відношень. A — координатний початок таблиці, а не позначення тональності.',
  tonicLabel: 'A3',
  anchor: { numerator: 2, denominator: 1 },
  source:
    'Надана власником таблиця docs/data/nat-tuning-table.csv: 12 позицій × 10 октав від A0 = 27 Гц. A4 є незалежною опорною частотою; A3 — початкова точка таблиці. '
    + 'Звірено з кадром відео ФAAR «Natural tuning system, 432 Hz & harmonic overtones vs 440 Hz» (NFxDcsCMMnM): таблиця на екрані збігається з цим профілем рядок у рядок — див. docs/faar/frames/table-crop.png.',
  notes: [
    note('a3', 'P1', 'A3', 3, 1, 1, 'Чиста прима · 1/1'),
    note('as3', 'P2', 'A♯3', 3, 25, 24, 'Мала секунда · 25/24 від A'),
    note('b3', 'P3', 'B3', 3, 9, 8, 'Велика секунда · 9/8 від A'),
    note('c4', 'P4', 'C4', 4, 6, 5, 'Мала терція · 6/5 від A'),
    note('cs4', 'P5', 'C♯4', 4, 5, 4, 'Велика терція · 5/4 від A'),
    note('d4', 'P6', 'D4', 4, 4, 3, 'Чиста кварта · 4/3 від A'),
    note('ds4', 'P7', 'D♯4', 4, 45, 32, 'Збільшена кварта · 45/32 від A'),
    note('e4', 'P8', 'E4', 4, 3, 2, 'Чиста квінта · 3/2 від A'),
    note('f4', 'P9', 'F4', 4, 8, 5, 'Мала секста · 8/5 від A'),
    note('fs4', 'P10', 'F♯4', 4, 5, 3, 'Велика секста · 5/3 від A'),
    note('g4', 'P11', 'G4', 4, 9, 5, 'Мала септима · 9/5 від A'),
    note('gs4', 'P12', 'G♯4', 4, 15, 8, 'Велика септима · 15/8 від A'),
    note('a4', 'P1', 'A4', 4, 2, 1, 'Чиста октава · 2/1'),
  ],
};


/**
 * Непарні гармоніки закритої труби — режим передування.
 *
 * Принцип узятий із овертон-флейт: труба без жодного отвору, а ноти беруться
 * передуванням на вищі резонанси. Різниця в тому, що овертон-флейта відкрита
 * з обох кінців і дає повний ряд 1:2:3:4, а наша труба закрита тростиною й дає
 * лише непарні 1:3:5:7.
 *
 * Через це перший стрибок — дванадцята (19 півтонів), а далі 8,8 / 5,8 / 4,4 /
 * 3,5 / 2,9. Це акорд, а не гама: 1-3-5-7 звучить як домінантсептакорд. Тому
 * режим не замінює отвори, а слугує діагностикою до свердління — чи взагалі
 * труба дістає третю гармоніку і чи тримає її.
 *
 * Джерела: закрита труба дає f = (2n−1)c/4L; ксафун бере другий регістр тиском
 * губи, а не клапаном. Числа для нашої основи 177,5 Гц перевірені тестом.
 */
const oddHarmonics: ProfileDefinition = {
  id: 'odd-harmonics',
  name: 'Непарні гармоніки · закрита труба',
  description:
    'Режим передування для труби без отворів: 1f, 3f, 5f, 7f… Перший стрибок — ' +
    'дванадцята, тому це акорд, а не гама. Слугує перевіркою перед свердлінням.',
  tonicLabel: 'f0',
  anchor: { numerator: 1, denominator: 1 },
  source:
    'Закрита труба: f = (2n−1)c/4L. Техніка другого регістра на тростині — тиск губи ' +
    'й глибина мундштука, як у ксафуна (Maui Xaphoon). Непарні гармоніки: 11 і 13 ' +
    'не вживаються як ступені, 7 — стилістичний вибір, а не ступінь гами.',
  notes: [
    note('h1', 'H1', '1f', 3, 1, 1, 'Основа: звучить з усіма отворами закритими'),
    note('h3', 'H3', '3f', 3, 3, 1, 'Дванадцята, +19.02 півтона — перший передув'),
    note('h5', 'H5', '5f', 3, 5, 1, '+27.86 півтона, на 14 центів нижче темперованої великої терції'),
    note('h7', 'H7', '7f', 3, 7, 1, '+33.69 півтона, на 31 цент нижче — «блюзова» септима, не ступінь'),
    note('h9', 'H9', '9f', 3, 9, 1, '+38.04 півтона, майже чиста велика секста над 3f'),
    note('h11', 'H11', '11f', 3, 11, 1, '+41.51 півтона, на 49 центів нижче — як ступінь не вживається'),
    note('h13', 'H13', '13f', 3, 13, 1, '+44.41 півтона, на 41 цент вище — як ступінь не вживається'),
  ],
};

export const profileDefinitions: ProfileDefinition[] = [
  cMajorFiveLimit,
  cMajorFiveLimitChromatic,
  aChromaticFiveLimit,
  cMajorPythagorean,
  aMinorFiveLimit,
  cMajorSevenLimit,
  // Indian profiles last: theirs is the only base note that is a movable Sa
  // rather than a fixed note name, and keeping them together makes that visible.
  // Two different questions, two different sets:
  //   ragaProfiles         — які ноти бере конкретна раґа;
  //   indianProfileDefinitions — уся шруті-решітка, з якої ті ноти вибирають.
  ...ragaProfiles,
  ...indianProfileDefinitions,
  // Режим передування — останнім: він діагностичний, не музичний.
  oddHarmonics,
];

/** Build every profile for one reference pitch. */
export function buildProfiles(
  referenceA4Hz: number,
  options: BuildProfileOptions = {},
): TuningProfile[] {
  return profileDefinitions.map((definition) => buildProfile(definition, referenceA4Hz, options));
}

export function buildProfilesById(referenceA4Hz: number): Map<string, TuningProfile> {
  return new Map(buildProfiles(referenceA4Hz).map((profile) => [profile.id, profile]));
}

export const DEFAULT_PROFILE_ID = cMajorFiveLimit.id;
