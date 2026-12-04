/**
 * Картки китайських систем для атласу (напрям C).
 *
 * Дані й джерела — у docs/CHINESE-TUNING.md. Тут вони у формі, яку перевіряє
 * `validateCard`: щоб дослідження не залишалося текстом, а було машинно чутливим
 * до помилок у числах.
 */

import type { AtlasCard, AtlasDegree } from '../core/atlas-card';

/** 十二律 у порядку породження, з відношеннями 3ⁿ:2ᵐ. */
const SHI_ER_LU: Array<{ id: string; label: string; numerator: number; denominator: number }> = [
  { id: 'huangzhong', label: '黃鐘 huángzhōng', numerator: 1, denominator: 1 },
  { id: 'linzhong', label: '林鐘 línzhōng', numerator: 3, denominator: 2 },
  { id: 'taicu', label: '太簇 tàicù', numerator: 9, denominator: 8 },
  { id: 'nanlü', label: '南呂 nánlǚ', numerator: 27, denominator: 16 },
  { id: 'guxian', label: '姑洗 gūxiǎn', numerator: 81, denominator: 64 },
  { id: 'yingzhong', label: '應鐘 yìngzhōng', numerator: 243, denominator: 128 },
  { id: 'ruibin', label: '蕤賓 ruíbīn', numerator: 729, denominator: 512 },
  { id: 'dalü', label: '大呂 dàlǚ', numerator: 2187, denominator: 2048 },
  { id: 'yize', label: '夷則 yízé', numerator: 6561, denominator: 4096 },
  { id: 'jiazhong', label: '夾鐘 jiázhōng', numerator: 19683, denominator: 16384 },
  { id: 'wuyi', label: '無射 wúyì', numerator: 59049, denominator: 32768 },
  { id: 'zhonglü', label: '仲呂 zhònglǚ', numerator: 177147, denominator: 131072 },
];

/** Тринадцятий крок циклу — та сама кома, що й піфагорійська. */
export const PYTHAGOREAN_COMMA = {
  ratio: { numerator: 531441, denominator: 524288 },
  cents: 23.46,
};

export const shiErLuCard: AtlasCard = {
  id: 'shi-er-lu',
  names: {
    uk: '十二律 · дванадцять люй',
    native: '十二律',
    transliteration: "shí'èr lǜ",
  },
  culture: { region: 'Китай', period: 'Ґуань-цзи бл. 645 до н. е. — Люй-ши чуньцю 239 до н. е.' },
  tonic: { label: '黃鐘 huángzhōng', role: 'опора набору' },
  degrees: SHI_ER_LU.map(
    (entry): AtlasDegree => ({
      id: entry.id,
      label: entry.label,
      ratio: { numerator: entry.numerator, denominator: entry.denominator },
    }),
  ),
  construction: {
    method: 'generated-cycle',
    description:
      '三分損益: довжина ×2/3 (下生, квінта вгору) і ×4/3 (上生, кварта вниз). ' +
      'Чергування не строге: між 應鐘 і 大呂 стоять два послідовні ×4/3.',
  },
  sources: [
    {
      kind: 'primary',
      citation: '《呂氏春秋·音律》 (239 до н. е.)',
      supports: 'порядок породження дванадцяти люй і правило «додай або відніми третину»',
    },
    {
      kind: 'primary',
      citation: '《後漢書·律歷上》 (111 н. е.)',
      supports: 'число 177 147 = 3¹¹ для 黃鐘 і правило ×2/3 униз, ×4/3 угору',
    },
    {
      kind: 'specialist',
      citation: 'Jonathan Service, «Chinese Music Theory», Sounding China, Harvard',
      supports: 'історичний контекст, датування, 京房 і 朱載堉',
    },
  ],
  evidence: { mathematical: 'fact', historical: 'attested', practice: 'documented', acoustic: 'none' },
  openQuestions: [
    '十二律 — набір опорних висот, а не звукоряд; уточнити, які саме лади з нього будували в різні епохи',
    'абсолютна висота 黃鐘 змінювалася між династіями — потрібне окреме дослідження стандартів',
  ],
};

export const wuShengCard: AtlasCard = {
  id: 'wu-sheng',
  names: { uk: '五聲 · пʼять ступенів', native: '五聲', transliteration: 'wǔ shēng' },
  culture: { region: 'Китай', period: 'класична теорія, від Чжоу' },
  tonic: { label: '宮 gōng', role: 'тоніка ладу' },
  degrees: [
    { id: 'gong', label: '宮 gōng', ratio: { numerator: 1, denominator: 1 } },
    { id: 'shang', label: '商 shāng', ratio: { numerator: 9, denominator: 8 } },
    { id: 'jue', label: '角 jué', ratio: { numerator: 81, denominator: 64 } },
    { id: 'zhi', label: '徵 zhǐ', ratio: { numerator: 3, denominator: 2 } },
    { id: 'yu', label: '羽 yǔ', ratio: { numerator: 27, denominator: 16 } },
  ],
  construction: {
    method: 'rational-set',
    description:
      'Пʼять ступенів із квінтового циклу; кожен може стати 宮, тому система транспонується ' +
      'й потребує дванадцяти люй як набору опор.',
  },
  sources: [
    {
      kind: 'primary',
      citation: '《管子·地員》 (бл. 645 до н. е.)',
      supports: 'найдавніший запис 三分損益 для пʼяти ступенів',
    },
    {
      kind: 'specialist',
      citation: 'Jonathan Service, «Chinese Music Theory»',
      supports: 'співвідношення пʼяти ступенів із дванадцятьма люй і транспозиція',
    },
  ],
  evidence: { mathematical: 'fact', historical: 'attested', practice: 'documented' },
};

export const zhuZaiyuCard: AtlasCard = {
  id: 'zhu-zaiyu-12tet',
  names: {
    uk: 'Рівномірна темперація Чжу Цзайюя',
    native: '十二平均律',
    transliteration: 'Zhū Zàiyù',
  },
  culture: { region: 'Китай, династія Мін', period: '律學新說, передмова 1584' },
  degrees: Array.from({ length: 12 }, (_, index) => ({
    id: `step-${index}`,
    label: `ступінь ${index}`,
    cents: index * 100,
  })),
  construction: {
    method: 'equal-division',
    divisions: 12,
    description:
      'Відношення сусідніх висот ¹²√2 = 1.059463094359295264561825 (25 знаків). ' +
      'Для струн — ¹²√2, для труб — ²⁴√2, бо висота в трубі не обернена до довжини.',
  },
  sources: [
    {
      kind: 'primary',
      citation: '朱載堉《律學新說》 (1584)',
      supports: 'означення рівномірної темперації й процедура обчислення',
    },
    {
      kind: 'peer-reviewed',
      citation: 'Xiaohan Zhou, «The Prince’s Mathematics and Acoustics», 2023',
      doi: '10.3724/sp.j.1461.2023.02028',
      supports: 'процедура коренів, ¹²√2 і ²⁴√2, звʼязок із взірцевою посудиною Чжоу',
    },
    {
      kind: 'specialist',
      citation: '«Zhu Zaiyu and Equal Temperament», CNDAO',
      supports: '25 знаків, кома 23,46 цента, неприйняття при дворі, Стевін',
    },
  ],
  evidence: {
    mathematical: 'fact',
    historical: 'attested',
    practice: 'documented',
    acoustic: 'modelled',
  },
  openQuestions: [
    'рівномірна темперація ніколи не була прийнята для придворної музики — чому саме, окреме питання',
    'твердження про передачу в Європу через Річчі не підтверджені; вважати результати незалежними',
  ],
};

export const zengHouYiCard: AtlasCard = {
  id: 'zeng-hou-yi-bells',
  names: {
    uk: 'Дзвони маркіза Ї з Цзен',
    native: '曾侯乙編鐘',
    transliteration: 'Zēng Hóu Yǐ biānzhōng',
  },
  culture: { region: 'Китай, Хубей', period: 'поховання бл. 433 до н. е., розкопано 1977–1978' },
  degrees: [
    { id: 'sui', label: 'sui — нижній тон (удар по центру)', cents: 0 },
    { id: 'gu-minor', label: 'gu — верхній, мала терція', cents: 312.4 },
    { id: 'gu-major', label: 'gu — верхній, велика терція', cents: 403.1 },
  ],
  reference: {
    noteId: 'sui',
    frequencyHz: 345,
    source: 'Braun 2003 за вимірюваннями Шанхайського музею (1982): ≈ F4 − 20 ¢',
  },
  construction: {
    method: 'measured',
    description:
      'Не теорія, а вимірювання 130 тонів 65 дзвонів. Інтервали sui–gu кластеряться біля ' +
      '312,4 ¢ (SD 13,8) і 403,1 ¢ (SD 18,1), повний розкид 210–490 ¢. Квінти в ряду ' +
      'C–G–D–A–E ≈ 696 ¢, тобто рівномірні, а не 702 ¢.',
  },
  sources: [
    {
      kind: 'measurement',
      citation: 'Шанхайський музей, лабораторні вимірювання частот дзвонів, 1982',
      locator: 'с. 89–92',
      supports: 'частоти 130 тонів; первинні дані для всіх інтервалів',
    },
    {
      kind: 'peer-reviewed',
      citation: 'Thomas D. Rossing, «Acoustics of Ancient Chinese Bells», ASA 1999',
      supports: 'два тони на дзвін; розкид 210–490 ¢; відсутність кореляції з розмірами',
    },
    {
      kind: 'specialist',
      citation: 'Martin Braun, «Tuning system in ancient Chinese Bells», 2003',
      supports: '312,4 ¢ і 403,1 ¢, опора ≈ 345 Гц, квінти ≈ 696 ¢',
    },
  ],
  evidence: {
    mathematical: 'derived',
    historical: 'attested',
    practice: 'documented',
    acoustic: 'measured',
  },
  openQuestions: [
    'як ливарники визначали інтервал між двома тонами — невідомо; гіпотеза «на слух і вибраковка» не доведена',
    'чи розкид 210–490 ¢ — допуск лиття, навмисна варіативність чи втрата практики',
    'написи згадують лади інших держав періоду Чжаньго — вказує на регіональні відмінності, вимірювань мало',
  ],
};

export const CHINESE_CARDS: AtlasCard[] = [
  shiErLuCard,
  wuShengCard,
  zhuZaiyuCard,
  zengHouYiCard,
];
