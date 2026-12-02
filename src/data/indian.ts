import type { ProfileDefinition, ProfileNoteDefinition } from '../core/scale';

/**
 * Індійський стрій: 22 шруті та дванадцять ступенів раґи.
 *
 * ## Чому це не «таблиця з трактату»
 *
 * Жоден класичний трактат не дає відношень для окремих шруті. Бгарата в
 * «Натьяшастрі» дає лише число 22, розподіл 4-3-2-4-4-3-2 і два обмеження
 * (Pa на одну шруті нижче ма-грами; шруті 13 і 9 названо консонантними), але
 * розміри кроків у тексті не визначені. Шарнґадева дає 22 назви й визначення
 * «шруті — розрізнювана на слух різниця висот», без чисел. Агобала дає довжини
 * струни, а не відношення.
 *
 * Тому будь-яка «таблиця 22 шруті» — це реконструкція XX–XXI століть. Тут
 * узято домінантну: три кроки 81/80, 25/24 і 256/243, як у 22-шруті-гармоніумі
 * Відʼядгара Оке, у Тгакура (2015) і в ухвалі Мадраської конференції 1929 року.
 * За Сathyanarayana (1970) у літературі налічують близько 250 різних наборів.
 *
 * ## Де джерела розходяться — і що тут з цього
 *
 * - Позиція 13 (верхня tīvra Ma): 729/512 (611,7¢) у Оке проти 64/45 (609,8¢) у
 *   Мадраської ухвали. Різниця 1,96¢. Тут **обидві**, окремими позиціями.
 * - komal Dha: 8/5 у Крішнасвамі й Оке проти 128/81 у kuyil — рівно 81/80.
 *   Тут 8/5 як основна, 128/81 як альтернативна.
 * - Dha = 12/7 за читанням Агобали (Iyengar 2018) **не закодовано**: септімальне
 *   значення, якого немає в жодній таблиці 22 шруті.
 * - 22-EDO **не закодовано**: це конкуруюча інтерпретація, а не індійський стрій.
 * - A = 432 Гц **не закодовано**: джерелами не засвідчено.
 *
 * ## Чого ці профілі не роблять
 *
 * Вони не виправляють виконавця. Виміряний розкид між виконавцями сягає
 * 30 центів, тож ціль «рівно 0 центів» тут була б неправдою про музику.
 * Орнаментика — meend, andolan, kampan, gamak — рухає висоту навмисно:
 * періодичні форми мають смугу 3–7,5 Гц. Тюнер показує відхилення, а не судить
 * про нього.
 */

function note(
  id: string,
  degree: string,
  label: string,
  octave: number,
  numerator: number,
  denominator: number,
  context: string,
  isAlternative = false,
): ProfileNoteDefinition {
  return {
    id,
    degree,
    label,
    octave,
    ratio: { numerator, denominator },
    context,
    ...(isAlternative ? { isAlternative: true } : {}),
  };
}

/**
 * Дванадцять ступенів, якими реально користуються.
 *
 * Sa тут — C4 лише для порівнянності з рештою профілів застосунку: в індійській
 * практиці sa рухома й абсолютної висоти не має. Важливий саме набір відношень.
 */
const ragaTwelve: ProfileDefinition = {
  id: 'indian-raga-12',
  movableSa: true,
  name: 'Раґа · 12 ступенів (22 шруті)',
  description:
    'Дванадцять ступенів із системи 22 шруті: шуддга й комал/тівра форми. ' +
    'Відношення за реконструкцією Оке, Тгакура (2015) і Мадраської ухвали 1929 року; ' +
    'сама таблиця 22 шруті є реконструкцією, а не текстом трактату.',
  tonicLabel: 'C4',
  anchor: { numerator: 5, denominator: 3 },
  source:
    'Реконструкція 22 шруті: Oke (22-shruti harmonium), Thakur 2015, ' +
    'All India Music Conference Madras 1929; звірено з kuyil Shruti Carnatic Tuner FAQ ' +
    'і Krishnaswamy AES 2003 Table 3. Sa рухома; тут C4 лише для порівнянності.',
  notes: [
    note('sa', 'Sa', 'C4 · Sa', 4, 1, 1, 'kuyil Shruti Carnatic Tuner FAQ; Krishnaswamy AES 2003 Table 3; Oke 22 · tonic; movable, no absolute pitch', false),
    note('komal-re', 'komal Re', 'D♭4 · komal Re', 4, 16, 15, 'kuyil; Krishnaswamy 2003; Oke (r2)', false),
    note('suddha-re', 'suddha Re', 'D4 · suddha Re', 4, 9, 8, 'kuyil; Krishnaswamy 2003; Oke (R2)', false),
    note('komal-ga', 'komal Ga', 'E♭4 · komal Ga', 4, 6, 5, 'kuyil; Krishnaswamy 2003; Oke (g2)', false),
    note('suddha-ga', 'suddha Ga', 'E4 · suddha Ga', 4, 5, 4, 'kuyil; Krishnaswamy 2003; Oke (G1)', false),
    note('suddha-ma', 'suddha Ma', 'F4 · suddha Ma', 4, 4, 3, 'kuyil; Krishnaswamy 2003; Oke (M1)', false),
    note('tivra-ma', 'tivra Ma', 'F♯4 · tivra Ma', 4, 45, 32, 'kuyil; Krishnaswamy 2003; Oke (m1) · alt 729/512 = 611.7 see alt_ layer', false),
    note('pa', 'Pa', 'G4 · Pa', 4, 3, 2, 'kuyil; Krishnaswamy 2003; Oke (P) · achala (immovable)', false),
    note('komal-dha', 'komal Dha', 'A♭4 · komal Dha', 4, 8, 5, 'Krishnaswamy 2003; Oke (d2) · SOURCES DISAGREE: kuyil gives 128/81 = 792.2', false),
    note('suddha-dha', 'suddha Dha', 'A4 · suddha Dha', 4, 5, 3, 'kuyil; Krishnaswamy 2003; Oke (D1)', false),
    note('komal-ni', 'komal Ni', 'B♭4 · komal Ni', 4, 9, 5, 'kuyil; Krishnaswamy 2003; Oke (n2)', false),
    note('suddha-ni', 'suddha Ni', 'B4 · suddha Ni', 4, 15, 8, 'kuyil; Krishnaswamy 2003; Oke (N1)', false),
    note('komal-re-lower', 'komal Re (lower)', 'D♭4 · komal Re (lower)', 4, 256, 243, 'Oke (r1); Thakur 2015; Komaragiri 2010 Table A-1 · 81/80 below 16/15', true),
    note('suddha-re-lower', 'suddha Re (lower)', 'D4 · suddha Re (lower)', 4, 10, 9, 'Oke (R1); Thakur 2015; Komaragiri 2010 · 81/80 below 9/8', true),
    note('komal-ga-lower', 'komal Ga (lower)', 'E♭4 · komal Ga (lower)', 4, 32, 27, 'Oke (g1); Thakur 2015; Komaragiri 2010 · 81/80 below 6/5', true),
    note('suddha-ga-upper', 'suddha Ga (upper)', 'E4 · suddha Ga (upper)', 4, 81, 64, 'Oke (G2); Thakur 2015; Komaragiri 2010 · 81/80 above 5/4', true),
    note('suddha-ma-upper', 'suddha Ma (upper)', 'F4 · suddha Ma (upper)', 4, 27, 20, 'Oke (M2); Thakur 2015; Komaragiri 2010 · 81/80 above 4/3', true),
    note('tivra-ma-upper-729', 'tivra Ma (upper)', 'F♯4 · tivra Ma (upper)', 4, 729, 512, 'Oke (m2) · SOURCES DISAGREE: 1929 Madras Conference, Thakur 2015, Komaragiri 2010', true),
    note('tivra-ma-upper-64', 'tivra Ma (upper)', 'F♯4 · tivra Ma (upper)', 4, 64, 45, 'All India Music Conference Madras 1929; Thakur 2015; Komaragiri 2010 T · 1.96 cents (schisma) below 729/512', true),
    note('komal-dha-lower', 'komal Dha (lower)', 'A♭4 · komal Dha (lower)', 4, 128, 81, 'Oke (d1); Thakur 2015; Komaragiri 2010 · 81/80 below 8/5', true),
    note('suddha-dha-upper', 'suddha Dha (upper)', 'A4 · suddha Dha (upper)', 4, 27, 16, 'Oke (D2); Thakur 2015; Komaragiri 2010 · 81/80 above 5/3', true),
    note('komal-ni-lower', 'komal Ni (lower)', 'B♭4 · komal Ni (lower)', 4, 16, 9, 'Oke (n1); Thakur 2015; Komaragiri 2010 · 81/80 below 9/5', true),
    note('suddha-ni-upper', 'suddha Ni (upper)', 'B4 · suddha Ni (upper)', 4, 243, 128, 'Oke (N2); Thakur 2015; Komaragiri 2010 · 81/80 above 15/8', true),
    note('sa-octave', 'Sa', 'C5 · Sa (октава)', 5, 2, 1, 'Октава 2/1', false),
  ],
};

/**
 * Повний набір: дванадцять ступенів плюс їхні сусідні позиції на 81/80.
 *
 * Саме на цьому наборі видно, що «22 шруті» — не двадцять два рівні кроки:
 * між сусідніми ступенями лежить або 81/80 (21,5¢), або 25/24 (70,7¢), або
 * 256/243 (90,2¢). Це і є головна властивість системи.
 */
const shrutiTwentyTwo: ProfileDefinition = {
  id: 'indian-22-shruti',
  movableSa: true,
  name: '22 шруті · повний набір',
  description:
    'Дванадцять ступенів і їхні сусідні шруті на 81/80. Показує, що 22 шруті — ' +
    'не рівні кроки: між позиціями лежить 81/80, 25/24 або 256/243.',
  tonicLabel: 'C4',
  anchor: { numerator: 5, denominator: 3 },
  source:
    'Oke (22-shruti harmonium), Thakur 2015, Komaragiri 2010 Table A-1; ' +
    'позиція 13 подана двома значеннями, бо джерела розходяться на 1,96¢.',
  notes: [
    note('sa', 'Sa', 'C4 · Sa', 4, 1, 1, 'kuyil Shruti Carnatic Tuner FAQ; Krishnaswamy AES 2003 Table 3; Oke 22 · tonic; movable, no absolute pitch', false),
    note('komal-re', 'komal Re', 'D♭4 · komal Re', 4, 16, 15, 'kuyil; Krishnaswamy 2003; Oke (r2)', false),
    note('suddha-re', 'suddha Re', 'D4 · suddha Re', 4, 9, 8, 'kuyil; Krishnaswamy 2003; Oke (R2)', false),
    note('komal-ga', 'komal Ga', 'E♭4 · komal Ga', 4, 6, 5, 'kuyil; Krishnaswamy 2003; Oke (g2)', false),
    note('suddha-ga', 'suddha Ga', 'E4 · suddha Ga', 4, 5, 4, 'kuyil; Krishnaswamy 2003; Oke (G1)', false),
    note('suddha-ma', 'suddha Ma', 'F4 · suddha Ma', 4, 4, 3, 'kuyil; Krishnaswamy 2003; Oke (M1)', false),
    note('tivra-ma', 'tivra Ma', 'F♯4 · tivra Ma', 4, 45, 32, 'kuyil; Krishnaswamy 2003; Oke (m1) · alt 729/512 = 611.7 see alt_ layer', false),
    note('pa', 'Pa', 'G4 · Pa', 4, 3, 2, 'kuyil; Krishnaswamy 2003; Oke (P) · achala (immovable)', false),
    note('komal-dha', 'komal Dha', 'A♭4 · komal Dha', 4, 8, 5, 'Krishnaswamy 2003; Oke (d2) · SOURCES DISAGREE: kuyil gives 128/81 = 792.2', false),
    note('suddha-dha', 'suddha Dha', 'A4 · suddha Dha', 4, 5, 3, 'kuyil; Krishnaswamy 2003; Oke (D1)', false),
    note('komal-ni', 'komal Ni', 'B♭4 · komal Ni', 4, 9, 5, 'kuyil; Krishnaswamy 2003; Oke (n2)', false),
    note('suddha-ni', 'suddha Ni', 'B4 · suddha Ni', 4, 15, 8, 'kuyil; Krishnaswamy 2003; Oke (N1)', false),
    note('komal-re-lower', 'komal Re (lower)', 'D♭4 · komal Re (lower)', 4, 256, 243, 'Oke (r1); Thakur 2015; Komaragiri 2010 Table A-1 · 81/80 below 16/15', true),
    note('suddha-re-lower', 'suddha Re (lower)', 'D4 · suddha Re (lower)', 4, 10, 9, 'Oke (R1); Thakur 2015; Komaragiri 2010 · 81/80 below 9/8', true),
    note('komal-ga-lower', 'komal Ga (lower)', 'E♭4 · komal Ga (lower)', 4, 32, 27, 'Oke (g1); Thakur 2015; Komaragiri 2010 · 81/80 below 6/5', true),
    note('suddha-ga-upper', 'suddha Ga (upper)', 'E4 · suddha Ga (upper)', 4, 81, 64, 'Oke (G2); Thakur 2015; Komaragiri 2010 · 81/80 above 5/4', true),
    note('suddha-ma-upper', 'suddha Ma (upper)', 'F4 · suddha Ma (upper)', 4, 27, 20, 'Oke (M2); Thakur 2015; Komaragiri 2010 · 81/80 above 4/3', true),
    note('tivra-ma-upper-729', 'tivra Ma (upper)', 'F♯4 · tivra Ma (upper)', 4, 729, 512, 'Oke (m2) · SOURCES DISAGREE: 1929 Madras Conference, Thakur 2015, Komaragiri 2010', true),
    note('tivra-ma-upper-64', 'tivra Ma (upper)', 'F♯4 · tivra Ma (upper)', 4, 64, 45, 'All India Music Conference Madras 1929; Thakur 2015; Komaragiri 2010 T · 1.96 cents (schisma) below 729/512', true),
    note('komal-dha-lower', 'komal Dha (lower)', 'A♭4 · komal Dha (lower)', 4, 128, 81, 'Oke (d1); Thakur 2015; Komaragiri 2010 · 81/80 below 8/5', true),
    note('suddha-dha-upper', 'suddha Dha (upper)', 'A4 · suddha Dha (upper)', 4, 27, 16, 'Oke (D2); Thakur 2015; Komaragiri 2010 · 81/80 above 5/3', true),
    note('komal-ni-lower', 'komal Ni (lower)', 'B♭4 · komal Ni (lower)', 4, 16, 9, 'Oke (n1); Thakur 2015; Komaragiri 2010 · 81/80 below 9/5', true),
    note('suddha-ni-upper', 'suddha Ni (upper)', 'B4 · suddha Ni (upper)', 4, 243, 128, 'Oke (N2); Thakur 2015; Komaragiri 2010 · 81/80 above 15/8', true),
    note('sa-octave', 'Sa', 'C5 · Sa (октава)', 5, 2, 1, 'Октава 2/1', false),
  ],
};

export const indianProfileDefinitions: ProfileDefinition[] = [ragaTwelve, shrutiTwentyTwo];
