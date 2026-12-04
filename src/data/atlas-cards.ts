import type { AtlasCard } from '../core/atlas-card';

/**
 * Перший корпус карток атласу.
 *
 * Кожна картка зібрана з дослідження (`docs/research/ATLAS-*.md`), а не написана
 * заново. Правило, яке тримає корпус чесним:
 *
 * - відношення є там, де його можна **обчислити** або воно **засвідчене**;
 * - де відношення немає — стоїть `cents`, а `evidence` каже, що це вимірювання,
 *   реконструкція чи топологія;
 * - жоден ступінь не має власного `hz`: частота живе лише в `reference`.
 *
 * `cents` тут записані явно, а не обчислюються на льоту, бо картки — це дані, а
 * не код. Валідатор (`validateCard`) перевіряє, що кожне записане значення
 * збігається з дробом; розбіжність понад 0.01 ¢ — помилка, а не попередження.
 */

const PYTHAGOREAN_DEGREES = [
  { id: 'c', label: 'C', ratio: { numerator: 1, denominator: 1 }, cents: 0.0 },
  { id: 'c-sharp', label: 'C♯', ratio: { numerator: 2187, denominator: 2048 }, cents: 113.685 },
  { id: 'd', label: 'D', ratio: { numerator: 9, denominator: 8 }, cents: 203.91 },
  { id: 'e-flat', label: 'E♭', ratio: { numerator: 19683, denominator: 16384 }, cents: 317.595 },
  { id: 'e', label: 'E', ratio: { numerator: 81, denominator: 64 }, cents: 407.82 },
  { id: 'f', label: 'F', ratio: { numerator: 4, denominator: 3 }, cents: 498.045 },
  { id: 'f-sharp', label: 'F♯', ratio: { numerator: 729, denominator: 512 }, cents: 611.73 },
  { id: 'g', label: 'G', ratio: { numerator: 3, denominator: 2 }, cents: 701.955 },
  { id: 'g-sharp', label: 'G♯', ratio: { numerator: 6561, denominator: 4096 }, cents: 815.64 },
  { id: 'a', label: 'A', ratio: { numerator: 27, denominator: 16 }, cents: 905.865 },
  { id: 'b-flat', label: 'B♭', ratio: { numerator: 59049, denominator: 32768 }, cents: 1019.55 },
  { id: 'b', label: 'B', ratio: { numerator: 243, denominator: 128 }, cents: 1109.775 },
];

const JUST_DEGREES = [
  { id: 'c', label: 'C', ratio: { numerator: 1, denominator: 1 }, cents: 0.0 },
  { id: 'c-sharp', label: 'C♯', ratio: { numerator: 16, denominator: 15 }, cents: 111.731 },
  { id: 'd', label: 'D', ratio: { numerator: 9, denominator: 8 }, cents: 203.91 },
  { id: 'e-flat', label: 'E♭', ratio: { numerator: 6, denominator: 5 }, cents: 315.641 },
  { id: 'e', label: 'E', ratio: { numerator: 5, denominator: 4 }, cents: 386.314 },
  { id: 'f', label: 'F', ratio: { numerator: 4, denominator: 3 }, cents: 498.045 },
  { id: 'f-sharp', label: 'F♯', ratio: { numerator: 45, denominator: 32 }, cents: 590.224 },
  { id: 'g', label: 'G', ratio: { numerator: 3, denominator: 2 }, cents: 701.955 },
  { id: 'g-sharp', label: 'G♯', ratio: { numerator: 8, denominator: 5 }, cents: 813.686 },
  { id: 'a', label: 'A', ratio: { numerator: 5, denominator: 3 }, cents: 884.359 },
  { id: 'b-flat', label: 'B♭', ratio: { numerator: 9, denominator: 5 }, cents: 1017.596 },
  { id: 'b', label: 'B', ratio: { numerator: 15, denominator: 8 }, cents: 1088.269 },
];

const LU_DEGREES = [
  { id: 'lu-1', label: '黃鐘', ratio: { numerator: 1, denominator: 1 }, cents: 0.0 },
  { id: 'lu-8', label: '林鐘', ratio: { numerator: 2187, denominator: 2048 }, cents: 113.685 },
  { id: 'lu-3', label: '太簇', ratio: { numerator: 9, denominator: 8 }, cents: 203.91 },
  { id: 'lu-10', label: '南呂', ratio: { numerator: 19683, denominator: 16384 }, cents: 317.595 },
  { id: 'lu-5', label: '姑洗', ratio: { numerator: 81, denominator: 64 }, cents: 407.82 },
  { id: 'lu-12', label: '應鐘', ratio: { numerator: 177147, denominator: 131072 }, cents: 521.505 },
  { id: 'lu-7', label: '蕤賓', ratio: { numerator: 729, denominator: 512 }, cents: 611.73 },
  { id: 'lu-2', label: '大呂', ratio: { numerator: 3, denominator: 2 }, cents: 701.955 },
  { id: 'lu-9', label: '夷則', ratio: { numerator: 6561, denominator: 4096 }, cents: 815.64 },
  { id: 'lu-4', label: '夾鐘', ratio: { numerator: 27, denominator: 16 }, cents: 905.865 },
  { id: 'lu-11', label: '無射', ratio: { numerator: 59049, denominator: 32768 }, cents: 1019.55 },
  { id: 'lu-6', label: '仲呂', ratio: { numerator: 243, denominator: 128 }, cents: 1109.775 },
];
/** Дванадцять ступенів, породжених дванадцятьма квінтами від опори. */
const PYTHAGOREAN: AtlasCard = {
  id: 'pythagorean-12',
  names: {
    uk: 'Піфагорійський стрій, 12 ступенів',
    native: 'Πυθαγόρειον σύστημα',
    transliteration: 'Pythagoreion systēma',
  },
  culture: { region: 'Середземномор’я', period: 'античність (реконструкція)' },
  tonic: { label: 'опора (будь-який тон)', role: 'movable' },
  degrees: PYTHAGOREAN_DEGREES,
  construction: {
    method: 'generated-cycle',
    divisions: 12,
    description: 'дванадцять квінт 3/2, кожна згорнута в одну октаву',
  },
  sources: [
    {
      kind: 'specialist',
      citation: 'Стандартний результат теорії музики; арифметика перевірена в ATLAS-A-MATHEMATICS.md',
      supports: 'відношення кожного ступеня як 3^k, згорнуте в октаву',
    },
  ],
  evidence: { mathematical: 'fact', historical: 'disputed', practice: 'unknown', acoustic: 'none' },
  openQuestions: [
    'Чи є єдина засвідчена конвенція, з якого тону починати настройку клавішних XVI–XVII ст.',
  ],
};

/** Той самий каркас, але ступені з 5-лімітними відношеннями. */
const JUST_5LIMIT: AtlasCard = {
  id: 'just-5-limit-12',
  names: { uk: 'Чистий стрій, 5-ліміт, 12 ступенів' },
  culture: { region: 'Європа', period: 'XVI–XIX ст.' },
  tonic: { label: 'опора (будь-який тон)', role: 'movable' },
  degrees: JUST_DEGREES,
  construction: {
    method: 'rational-set',
    divisions: 12,
    description: 'явна таблиця відношень, чисельники й знаменники якої мають прості множники не більше 5',
  },
  sources: [
    {
      kind: 'specialist',
      citation: 'Стандартний набір 5-лімітного строю; арифметика перевірена в ATLAS-A-MATHEMATICS.md',
      supports: 'відношення 16/15, 9/8, 6/5, 5/4, 4/3, 45/32, 3/2, 8/5, 5/3, 9/5, 15/8',
    },
  ],
  evidence: { mathematical: 'fact', historical: 'attested', practice: 'unknown', acoustic: 'none' },
  openQuestions: [
    'Чи використовувалась саме ця таблиця в практиці, чи вона є теоретичною збіркою',
  ],
};

/**
 * Китайські дванадцять люй за 三分損益.
 *
 * Порядок ступенів — **за висотою**, як їх перелічують традиційно. Порядок
 * породження інший: ланцюг починається з 黃鐘, далі йде 林鐘, і так далі.
 * Це не дрібниця: саме через різницю порядків таблиці різних традицій
 * виглядають несхожими, хоч числа в них ті самі.
 */
const CHINESE_LU: AtlasCard = {
  id: 'chinese-shi-er-lu',
  names: {
    uk: 'Дванадцять люй',
    native: '十二律',
    transliteration: 'shí’èr lǜ',
  },
  culture: { region: 'Китай', period: 'Хань і далі' },
  tonic: { label: '黃鐘 huángzhōng', role: 'movable' },
  degrees: LU_DEGREES,
  construction: {
    method: 'generated-cycle',
    divisions: 12,
    description:
      '三分損益: від довжини віднімають третину (×2/3) або додають третину (×4/3), чергуючи; висота обернено пропорційна довжині',
  },
  sources: [
    {
      kind: 'primary',
      citation: '史記·律書 (Shǐjì, «Трактат про люй»), розділ 生鐘分',
      supports: 'дроби ланцюга; звірка кожного знаменника — в ATLAS-C-CHINA.md',
      locator: 'розділ 生鐘分',
    },
    {
      kind: 'specialist',
      citation: 'ATLAS-C-CHINA.md, розділ 3 і підсумкова таблиця',
      supports: 'алгоритм чергування й повний ланцюг дробів',
    },
  ],
  evidence: { mathematical: 'fact', historical: 'attested', practice: 'reported', acoustic: 'none' },
  openQuestions: [
    'Абсолютна висота huángzhōng змінювалась від династії до династії; жодне число не є «справжнім»',
    'Чи застосовували 三分損益 до реальних трубок без поправки на отвір',
  ],
};

/**
 * Рівномірний поділ октави на дванадцять частин.
 *
 * Відношень немає взагалі — і це не пропуск, а властивість системи. Ступені
 * задані центами, бо 2^(1/12) не є дробом.
 */
const EQUAL_12: AtlasCard = {
  id: 'equal-12-tet',
  names: { uk: 'Рівномірна темперація, 12 ступенів' },
  culture: { region: 'Європа (поширена всесвітньо)', period: 'XVIII ст. — дотепер' },
  tonic: { label: 'опора (будь-який тон)', role: 'movable' },
  degrees: Array.from({ length: 12 }, (_, index) => ({
    id: `step-${index}`,
    label: `${index}`,
    cents: Math.round(index * 100 * 1000) / 1000,
  })),
  construction: {
    method: 'equal-division',
    divisions: 12,
    description: 'октава поділена на дванадцять рівних частин; кожен крок — 2^(1/12)',
  },
  sources: [
    {
      kind: 'specialist',
      citation: 'Стандартний результат теорії музики',
      supports: 'крок 100 ¢; відхилення від чистих інтервалів — у ATLAS-A-MATHEMATICS.md, розділ 5',
    },
  ],
  evidence: { mathematical: 'fact', historical: 'attested', practice: 'documented', acoustic: 'none' },
  openQuestions: ['Які саме інструменти й репертуари вважати «рівномірно темперованими» на практиці'],
};

/**
 * Двадцять два шруті як **топологія**, а не як набір частот.
 *
 * Це головне, що документ B доводить: розподіл 4-3-2-4-4-3-2 описує кількість
 * інтервалів між сварами, але **не дає їхніх розмірів**. Тому тут немає ні
 * дробів, ні центів — і це чесний стан, а не незаповнене поле.
 */
const SHRUTI_22_TOPOLOGY: AtlasCard = {
  id: 'shruti-22-topology',
  names: { uk: 'Двадцять два шруті (топологія)', native: 'श्रुति', transliteration: 'śruti' },
  culture: { region: 'Індія', period: 'від Нāṭyaśāstra (реконструкція)' },
  tonic: { label: 'sa', role: 'movable' },
  degrees: (() => {
    const distribution = [4, 3, 2, 4, 4, 3, 2];
    const svara = ['Sa', 'Re', 'Ga', 'Ma', 'Pa', 'Dha', 'Ni'];
    const out: AtlasCard['degrees'] = [];
    let position = 0;
    distribution.forEach((count, index) => {
      out.push({ id: `pos-${position}`, label: `${svara[index]} (початок групи, ${count} шруті)`, topological: true });
      position += count;
    });
    out.push({ id: `pos-${position}`, label: 'Sa (октава)', topological: true });
    return out;
  })(),
  construction: {
    method: 'other',
    description: 'топологічний розподіл 4-3-2-4-4-3-2 між сварами; розміри кроків джерелом не задані',
  },
  sources: [
    {
      kind: 'primary',
      citation: 'Nāṭyaśāstra, розділ про śruti (через SHRUTI-22-REFERENCE.md)',
      supports: 'розподіл кількості шруті між сварами, без розмірів інтервалів',
    },
    {
      kind: 'specialist',
      citation: 'ATLAS-B-INDIA.md, розділ 2 і таблиця 22 шруті',
      supports: 'сім конкуруючих реконструкцій і те, що жодна не є загальновизнаною',
    },
  ],
  evidence: { mathematical: 'reconstruction', historical: 'disputed', practice: 'documented', acoustic: 'none' },
  openQuestions: [
    'Розміри кроків не задані джерелом: 22-EDO, 3-лімітна й 5-лімітна реконструкції дають різні числа',
    'Нумерація шруті в сучасних таблицях не збігається з текстовою',
  ],
};

export const ATLAS_CARDS: readonly AtlasCard[] = [
  PYTHAGOREAN,
  JUST_5LIMIT,
  CHINESE_LU,
  EQUAL_12,
  SHRUTI_22_TOPOLOGY,
];
