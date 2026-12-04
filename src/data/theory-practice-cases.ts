/**
 * Перевірка власної гіпотези: чи розходяться записані теорії сильніше за практику
 * **в усіх** традиціях?
 *
 * Гіпотезу я сформулював після макаму: там розбіжність двох теорій (36 ¢) більша
 * за розкид практики (25 ¢). Природне питання — чи це загальна властивість.
 *
 * Відповідь: **ні**. З трьох виміряних випадків гіпотеза тримається в одному.
 * Модуль рахує це явно, щоб гіпотеза не жила в тексті без заперечення.
 */

export interface TheoryPracticeCase {
  id: string;
  label: string;
  /** Наскільки розходяться між собою записані значення, у центах. */
  theorySpreadCents: number;
  /**
   * Наскільки гуляє виміряна практика, у центах.
   * `undefined` — коли література подає діапазони по ступенях, а не одне число.
   */
  practiceSpreadCents?: number;
  /** Що саме є «теорією» в цьому випадку — від цього залежить висновок. */
  theoryKind: 'notation-convention' | 'inscribed-specification' | 'imposed-model' | 'treatise-rule';
  source: string;
}

/**
 * Три випадки, де є і записане значення, і вимірювання.
 *
 * Дані зібрані в попередніх документах: `docs/MAQAM-INTONATION.md`,
 * `docs/MEASURED-TUNINGS.md`, `docs/CHINESE-TUNING.md`.
 */
export const THEORY_PRACTICE_CASES: TheoryPracticeCase[] = [
  {
    id: 'maqam-rast',
    label: 'Rast: арабська 350 ¢ проти турецької 386 ¢',
    // 386.31 − 350 = 36.31
    theorySpreadCents: 36.31,
    // виміряно 340–365
    practiceSpreadCents: 25,
    theoryKind: 'notation-convention',
    source: 'Marcus 1993; зведення в docs/MAQAM-INTONATION.md',
  },
  {
    id: 'zeng-bells',
    label: 'Дзвони Цзен: написи кажуть терція, міряно 210–490 ¢',
    // Написи розрізняють велику й малу терцію: 400 − 300 = 100.
    theorySpreadCents: 100,
    // виміряний розкид sui–gu
    practiceSpreadCents: 280,
    theoryKind: 'inscribed-specification',
    source: 'Rossing 1999; Braun 2003; docs/CHINESE-TUNING.md',
  },
  {
    id: 'gamelan-slendro',
    label: 'Sléndro: модель 240 ¢ рівно проти виміряних 214–275 ¢',
    // Числової теорії, яка б розходилася сама з собою, тут немає: модель одна.
    theorySpreadCents: 0,
    practiceSpreadCents: 61,
    theoryKind: 'imposed-model',
    source: 'Surjodiningrat et al. 1972/1993; docs/MEASURED-TUNINGS.md',
  },
  {
    id: 'shruti-22',
    label: '22 шруті: реконструкції R1, R2, R3 розходяться до 43 ¢',
    // Максимум |Δ| між R1 (ланцюг 7L+10C+5M) і R2 (22-EDO): 42.82 ¢ на Mārjanī.
    // Пораховано з таблиці в docs/research/ATLAS-B-INDIA.md, розділ 8.
    theorySpreadCents: 42.82,
    // Вимірювання раґ подають діапазони по ступенях і раґах, а не один розкид.
    theoryKind: 'treatise-rule',
    source: 'docs/research/ATLAS-B-INDIA.md, розд. 8; Jairazbhoy & Stone 1963; Rao 1990-ті',
  },
];

export type HypothesisVerdict =
  | 'theory-differs-more'
  | 'practice-differs-more'
  | 'no-theory-to-compare'
  | 'practice-not-quantified';

/**
 * Чи підтверджує випадок гіпотезу «теорії розходяться сильніше за практику».
 */
export function verdictFor(entry: TheoryPracticeCase): HypothesisVerdict {
  if (entry.theorySpreadCents === 0) return 'no-theory-to-compare';
  if (entry.practiceSpreadCents === undefined) return 'practice-not-quantified';
  return entry.theorySpreadCents > entry.practiceSpreadCents
    ? 'theory-differs-more'
    : 'practice-differs-more';
}

export interface HypothesisSummary {
  supported: number;
  refuted: number;
  notComparable: number;
  notQuantified: number;
  /** Чи тримається гіпотеза в усіх випадках, де є що порівнювати. */
  universal: boolean;
}

export function summariseHypothesis(cases: TheoryPracticeCase[] = THEORY_PRACTICE_CASES): HypothesisSummary {
  let supported = 0;
  let refuted = 0;
  let notComparable = 0;
  let notQuantified = 0;
  for (const entry of cases) {
    const verdict = verdictFor(entry);
    if (verdict === 'theory-differs-more') supported += 1;
    else if (verdict === 'practice-differs-more') refuted += 1;
    else if (verdict === 'practice-not-quantified') notQuantified += 1;
    else notComparable += 1;
  }
  const comparable = supported + refuted;
  return {
    supported,
    refuted,
    notComparable,
    notQuantified,
    universal: comparable > 0 && refuted === 0,
  };
}

/**
 * Чи пов'язана сила гіпотези з типом теорії.
 *
 * У макамі теорія — **нотаційна конвенція** (24-EDO Каїрського конгресу): вона
 * описує практику словами, тому й розходиться з іншими описами.
 * У дзвонах теорія **висічена на самому інструменті** — вона фізична
 * специфікація, і практика розходиться набагато сильніше за неї.
 */
export function theoryKindMatchesSupport(entry: TheoryPracticeCase): boolean {
  return entry.theoryKind === 'notation-convention' && verdictFor(entry) === 'theory-differs-more';
}
