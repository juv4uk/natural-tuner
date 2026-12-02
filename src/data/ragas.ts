import type { ProfileDefinition } from '../core/scale';

/**
 * Indian ragas as exact rational ratios.
 *
 * Three ragas chosen so that together they cover different kinds of uncertainty:
 * Yaman is the clean case (one altered note, and the same scale a six-hole bansuri
 * gives with open fingering), Bhairav has two komal notes with andolita, and Todi is
 * the case where measurements point at the *lower* positions of the komal notes.
 *
 * What these are NOT: a claim that Indian tuning is just intonation, or that 22 shrutis
 * are ratios. Neither is true. The 22 shrutis are positions in a scheme with no
 * fractions in Natyashastra; every 22-ratio table is a later reconstruction, and more
 * than two hundred of them exist. The five-limit numbers here are a reconstruction
 * credited in each `source`, presented as a project choice rather than as a standard.
 *
 * Sa is movable, so the base note of a profile is Sa and `anchor` is A4/Sa. Presets
 * 415/432/440/442 rescale every profile and change no ratio.
 *
 * Generated from docs/INDIAN-TUNING.md research; see that file for the sources and for
 * which readings are contested.
 */

const ragaYaman: ProfileDefinition = {
  id: "raga-yaman-5lim",
  name: "Раґа Яман · 5-limit, Sa = C4",
  description:
    "Калян-тгат: S R G M^ P D N. Єдина змінена нота — тівра Ма. Калібрувальний випадок: цю саму гаму дає відкрита аплікатура шестидіркового бансурі.",
  tonicLabel: "Sa = C4",
  anchor: { numerator: 5, denominator: 3 },
  source:
    "5-гранична реконструкція (проєктний вибір, не стандарт). Схема ступенів — тгат Bhatkhande; значення звірені з IAS Resonance 20(6) табл. 2.2, Komaragiri (2010, дод. A) і Oke (22shruti.com). Раґа: Yaman/Kalyan; ваді Ga, самваді Ni.",
  raga: {
    thaat: "Kalyan",
    // Bhatkhande's own ascent is heptatonic and includes Pa; modern practice
    // avoids Sa and Pa upward. Both are defensible, so the panel shows the modern
    // form and the confidence note says what it is a choice between.
    aroha: ["S", "R", "G", "M^", "D", "N", "S'"],
    avaroha: ["S'", "N", "D", "P", "M^", "G", "R", "S"],
    vaadi: "G",
    samvadi: "N",
    pakad: ".N R G R S · P M^ G R S",
    time: "перша прахара ночі (≈18:00–21:00); Bor подає ≈21:00–24:00",
    confidence:
      "Тгат, ваді (Ґа) і самваді (Ні), авароха — усталені. Ароха — спірна: у Бгаткгандe вона семиступенева й містить Pa, сучасна практика обходить Sa і Pa у висхідному русі. Показано сучасну форму; це вибір, а не єдина традиція. Час — перша прахара ночі, але Bor ставить раґу на прахару пізніше.",
  },
  notes: [
    { id: "s4", degree: "S", label: "Sa", octave: 4, ratio: { numerator: 1, denominator: 1 }, context: "Тоніка" },
    { id: "r4", degree: "R", label: "Re", octave: 4, ratio: { numerator: 9, denominator: 8 }, context: "Шуддга Ре" },
    { id: "g4", degree: "G", label: "Ga", octave: 4, ratio: { numerator: 5, denominator: 4 }, context: "Шуддга Ґа, ваді" },
    { id: "g4-pyth", degree: "G", label: "Ga · піфагорійська", octave: 4, ratio: { numerator: 81, denominator: 64 }, context: "Альтернатива: +21.51¢ до 5/4", isAlternative: true },
    { id: "m4-tivra", degree: "M^", label: "Ma тівра", octave: 4, ratio: { numerator: 45, denominator: 32 }, context: "Тівра Ма" },
    { id: "m4-tivra-pyth", degree: "M^", label: "Ma тівра · піфагорійська", octave: 4, ratio: { numerator: 729, denominator: 512 }, context: "Альтернатива: +21.51¢", isAlternative: true },
    { id: "p4", degree: "P", label: "Pa", octave: 4, ratio: { numerator: 3, denominator: 2 }, context: "Панчама" },
    { id: "d4", degree: "D", label: "Dha", octave: 4, ratio: { numerator: 27, denominator: 16 }, context: "Шуддга Дга" },
    { id: "d4-5lim", degree: "D", label: "Dha · 5-гранична", octave: 4, ratio: { numerator: 5, denominator: 3 }, context: "Альтернатива: −21.51¢", isAlternative: true },
    { id: "n4", degree: "N", label: "Ni", octave: 4, ratio: { numerator: 15, denominator: 8 }, context: "Шуддга Ні, самваді" },
    { id: "s5", degree: "S'", label: "Sa (тара)", octave: 5, ratio: { numerator: 2, denominator: 1 }, context: "Октава" },
  ],
};

const ragaBhairav: ProfileDefinition = {
  id: "raga-bhairav-5lim",
  name: "Раґа Бгайрав · 5-limit, Sa = C4",
  description:
    "Бгайрав-тгат: S r G m P d N. Комал Ре і комал Дга виконують з андоланом; обидві позиції подані з альтернативами, бо вимірювання дають ≈90¢ і ≈112¢.",
  tonicLabel: "Sa = C4",
  anchor: { numerator: 5, denominator: 3 },
  source:
    "5-гранична реконструкція (проєктний вибір, не стандарт). Схема ступенів — тгат Bhatkhande; значення звірені з IAS Resonance 20(6) табл. 2.2, Komaragiri (2010, дод. A) і Oke (22shruti.com). Раґа: Bhairav; ваді komal Dha, самваді komal Re.",
  raga: {
    thaat: "Bhairav",
    // Bhairav is symmetric: the same seven degrees up and down. Its identity is
    // the slow andolita on komal Re and komal Dha, which no ratio can hold.
    aroha: ["S", "r", "G", "m", "P", "d", "N", "S'"],
    avaroha: ["S'", "N", "d", "P", "m", "G", "r", "S"],
    vaadi: "d",
    samvadi: "r",
    pakad: "G m d d P · G m r r S",
    time: "перша прахара дня, світанок (≈06:00–09:00)",
    confidence:
      "Тгат, авароха, ваді (комал Дга) і самваді (комал Ре) — усталені; один академічний виклад подає пару в зворотному порядку, імовірно через друкарську помилку. Ароха має документований старіший варіант із пʼятьма ступенями. Головне в Бгайраві — андолан комал Ре і комал Дга, тобто рух висоти, якого профіль із одним дробом на ступінь передати не може: альтернативні позиції в notes показують межі цього руху, а не другу «правильну» ноту.",
  },
  notes: [
    { id: "s4", degree: "S", label: "Sa", octave: 4, ratio: { numerator: 1, denominator: 1 }, context: "Тоніка" },
    { id: "r4", degree: "r", label: "Re комал", octave: 4, ratio: { numerator: 16, denominator: 15 }, context: "З андоланом" },
    { id: "r4-ati", degree: "r", label: "Re комал · нижня", octave: 4, ratio: { numerator: 256, denominator: 243 }, context: "Альтернатива: −21.51¢", isAlternative: true },
    { id: "g4", degree: "G", label: "Ga", octave: 4, ratio: { numerator: 5, denominator: 4 }, context: "Шуддга Ґа" },
    { id: "m4", degree: "m", label: "Ma", octave: 4, ratio: { numerator: 4, denominator: 3 }, context: "Шуддга Ма" },
    { id: "p4", degree: "P", label: "Pa", octave: 4, ratio: { numerator: 3, denominator: 2 }, context: "Панчама" },
    { id: "d4", degree: "d", label: "Dha комал", octave: 4, ratio: { numerator: 8, denominator: 5 }, context: "З андоланом, ваді" },
    { id: "d4-low", degree: "d", label: "Dha комал · нижня", octave: 4, ratio: { numerator: 128, denominator: 81 }, context: "Альтернатива: −21.51¢", isAlternative: true },
    { id: "n4", degree: "N", label: "Ni", octave: 4, ratio: { numerator: 15, denominator: 8 }, context: "Шуддга Ні" },
    { id: "s5", degree: "S'", label: "Sa (тара)", octave: 5, ratio: { numerator: 2, denominator: 1 }, context: "Октава" },
  ],
};

const ragaMiyanKiTodi: ProfileDefinition = {
  id: "raga-miyan-ki-todi-5lim",
  name: "Раґа Міян-кі Тоді · 5-limit, Sa = C4",
  description:
    "Тоді-тгат: S r g M^ P d N. Нижні позиції комал Ре і комал Ґа — за вимірюваннями Rao & van der Meer (2004).",
  tonicLabel: "Sa = C4",
  anchor: { numerator: 5, denominator: 3 },
  source:
    "5-гранична реконструкція (проєктний вибір, не стандарт). Схема ступенів — тгат Bhatkhande; значення звірені з IAS Resonance 20(6) табл. 2.2, Komaragiri (2010, дод. A) і Oke (22shruti.com). Раґа: Miyan ki Todi; ваді komal Dha, самваді komal Ga.",
  raga: {
    thaat: "Todi",
    // Pa is weak in this raga and is usually skipped on the way up; the descent
    // restores it. Six of the seven degrees are altered or lowered, which is why
    // Todi is the case where measurements point at the lower shruti positions.
    aroha: ["S", "r", "g", "M^", "d", "N", "S'"],
    avaroha: ["S'", "N", "d", "P", "M^", "g", "r", "S"],
    vaadi: "d",
    samvadi: "g",
    pakad: ".d .N S r g · r g r S",
    time: "друга прахара (≈09:00–12:00); Raja слідом за Бгаткгандe ставить раніше",
    confidence:
      "Тгат, набір ступенів і авароха — усталені; Pa слабка й у висхідному русі зазвичай пропущена. ВАДІ Й САМВАДІ — найменш усталене поле з трьох раґ: Бгаткгандe називає ваді комал Дга, але сам занотовує, що частина шкіл віддає цю роль комал Ґа; Thakurdas міняє пару місцями, а Subbarao утримується від вибору. Показано більшість, і це вибір, а не згода джерел. Нижні позиції комал Ре і комал Ґа — за вимірюваннями Rao & van der Meer (2004), тобто вимірювання, а не припис традиції; комал Дга тут також аті-комал.",
  },
  notes: [
    { id: "s4", degree: "S", label: "Sa", octave: 4, ratio: { numerator: 1, denominator: 1 }, context: "Тоніка" },
    { id: "r4", degree: "r", label: "Re комал", octave: 4, ratio: { numerator: 256, denominator: 243 }, context: "Нижня позиція (≈90¢)" },
    { id: "r4-jl", degree: "r", label: "Re комал · 16/15", octave: 4, ratio: { numerator: 16, denominator: 15 }, context: "Альтернатива: +21.51¢", isAlternative: true },
    { id: "g4", degree: "g", label: "Ga комал", octave: 4, ratio: { numerator: 32, denominator: 27 }, context: "Нижня позиція (≈294¢), самваді" },
    { id: "g4-jl", degree: "g", label: "Ga комал · 6/5", octave: 4, ratio: { numerator: 6, denominator: 5 }, context: "Альтернатива: +21.51¢", isAlternative: true },
    { id: "m4-tivra", degree: "M^", label: "Ma тівра", octave: 4, ratio: { numerator: 45, denominator: 32 }, context: "Тівра Ма" },
    { id: "p4", degree: "P", label: "Pa", octave: 4, ratio: { numerator: 3, denominator: 2 }, context: "Слабка; у висхідному русі часто пропущена" },
    { id: "d4", degree: "d", label: "Dha комал", octave: 4, ratio: { numerator: 8, denominator: 5 }, context: "Ваді" },
    { id: "n4", degree: "N", label: "Ni", octave: 4, ratio: { numerator: 15, denominator: 8 }, context: "Шуддга Ні" },
    { id: "s5", degree: "S'", label: "Sa (тара)", octave: 5, ratio: { numerator: 2, denominator: 1 }, context: "Октава" },
  ],
};
export const ragaProfiles: ProfileDefinition[] = [
  ragaYaman,
  ragaBhairav,
  ragaMiyanKiTodi,
];
