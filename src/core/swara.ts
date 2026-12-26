import type { TuningNote, TuningProfile } from './scale';

/**
 * Свара-відлік: що грає інструмент **відносно Са**, а не відносно C4.
 *
 * В індійській практиці немає концертної висоти: Са обирають на кожен виступ, і
 * все інше називають відносно неї. Тому «виміряно F♯4» — це не те, що потрібно
 * гравцеві; потрібно «tivra Ma, мадгʼя, −4 ¢ від Са».
 *
 * Три регістри — mandra (нижче Са), madhya (від Са до Са′) і tāra (вище Са′) —
 * частина тієї самої мови, і без них назва свары неповна.
 *
 * Функції чисті: жодного DOM, жодного стану. Захоплення Са вже живе в
 * `main.ts`; сюди воно приходить числом.
 */

export type SwaraRegister = 'mandra' | 'madhya' | 'tara';

export interface SwaraReadout {
  /** Ступінь як він записаний у профілі: Sa, komal Re, shuddha Ga, tivra Ma… */
  swara: string;
  /** Регістр відносно Са. */
  register: SwaraRegister;
  /** Відхилення від цільової позиції цієї свары, у центах. */
  centsOff: number;
  /** Цільова частота цієї позиції в тому регістрі, де прозвучала нота. */
  targetHz: number;
  /** Номер октави відносно Са: 0 — від Са до Са′, −1 — октавою нижче. */
  octaveFromSa: number;
}

const REGISTER_NAMES: Record<SwaraRegister, string> = {
  mandra: 'мандра',
  madhya: 'мадгʼя',
  tara: 'тара',
};

export function registerName(register: SwaraRegister): string {
  return REGISTER_NAMES[register];
}

/**
 * Ступені саргаму, як вони записані в профілях раґ.
 *
 * `S` — Са, `S'` — Са октавою вище, великі літери — шуддга, малі — комал,
 * `M^` — тівра Ма. Західні профілі мають власні позначки (P1, P5…), тому набір
 * ступенів і є ознакою: інакше UI показував би «P5 · мадгʼя», тобто вигадану
 * індійську назву для західної гами.
 */
const SWARA_DEGREES = new Set(['S', "S'", 'R', 'r', 'G', 'g', 'm', 'M', 'M^', 'P', 'D', 'd', 'N', 'n']);

/**
 * Ступінь записаний свара-мовою?
 *
 * У репозиторії дві конвенції, і обидві законні: раґи пишуть скорочено (`S`,
 * `M^`, `d`), а повний набір шруті — словами (`Sa`, `tivra Ma`, `komal Dha`).
 * Приймати тільки одну означало б оголосити чужу половину даних «не індійською».
 */
function isSwaraDegree(degree: string): boolean {
  if (SWARA_DEGREES.has(degree)) return true;
  return /^(Sa|Pa|komal (Re|Ga|Dha|Ni)|suddha (Re|Ga|Ma|Dha|Ni)|tivra Ma)( \((lower|upper)\))?$/.test(degree);
}

export function isSwaraProfile(profile: TuningProfile): boolean {
  if (profile.notes.length === 0) return false;
  const hasSa = profile.notes.some((note) => note.degree === 'S' || note.degree === 'Sa');
  return hasSa && profile.notes.every((note) => isSwaraDegree(note.degree));
}

/** Назва свары для показу: `S` → «Sa», `d` → «komal Dha». */
export function swaraDisplayName(degree: string): string {
  // Словесні назви вже читабельні — повертаємо як є.
  if (!SWARA_DEGREES.has(degree)) return degree;
  switch (degree) {
    case 'S': return 'Sa';
    case "S'": return 'Sa′';
    case 'R': return 'shuddha Re';
    case 'r': return 'komal Re';
    case 'G': return 'shuddha Ga';
    case 'g': return 'komal Ga';
    case 'm': return 'shuddha Ma';
    case 'M': return 'shuddha Ma';
    case 'M^': return 'tivra Ma';
    case 'P': return 'Pa';
    case 'D': return 'shuddha Dha';
    case 'd': return 'komal Dha';
    case 'N': return 'shuddha Ni';
    case 'n': return 'komal Ni';
    default: return degree;
  }
}

/**
 * Регістр для частоти відносно Са: нижче Са — мандра, від Са до Са′ — мадгʼя,
 * вище Са′ — тара.
 *
 * Межі включні знизу: рівно Са — це мадгʼя, рівно Са′ — теж мадгʼя (октава
 * належить нижньому регістру, як і в нотації, де Са′ завершує мадгʼю).
 */
export function swaraRegister(frequencyHz: number, saHz: number): SwaraRegister {
  if (!(frequencyHz > 0) || !(saHz > 0)) {
    throw new RangeError('Частота й Са мусять бути додатними.');
  }
  if (frequencyHz < saHz) return 'mandra';
  if (frequencyHz >= saHz * 2) return 'tara';
  return 'madhya';
}

/**
 * Свара-відлік для виміряної частоти.
 *
 * Повертає `null`, якщо профіль не індійський: західній гамі свара-назви не
 * належать, і вигадувати їх означало б обманювати.
 *
 * Позиції шукаються за інтервалом, а не за абсолютною висотою — так само, як
 * `nearestDegree`. Тому нота, зіграна октавою нижче, знаходить свою свару, а
 * `octaveFromSa` каже, на скільки октав вона нижча.
 */
export function swaraReadout(
  profile: TuningProfile,
  frequencyHz: number,
  saHz: number,
): SwaraReadout | null {
  if (!isSwaraProfile(profile)) return null;
  if (!(frequencyHz > 0) || !(saHz > 0)) return null;

  let best: SwaraReadout | null = null;
  for (const note of profile.notes) {
    const candidate = readoutForNote(note, frequencyHz, saHz);
    if (candidate === null) continue;
    if (best === null || Math.abs(candidate.centsOff) < Math.abs(best.centsOff) - 0.5) {
      best = candidate;
      continue;
    }
    const tied = Math.abs(Math.abs(candidate.centsOff) - Math.abs(best.centsOff)) <= 0.5;
    if (!tied) continue;

    // Рівна відстань трапляється законно: Са і Са октавою вище обидві дають
    // нуль центів, бо позиції шукаються за інтервалом. Показувати треба ту, що
    // записана в тому регістрі, де нота прозвучала, тобто з нульовим зсувом.
    if (Math.abs(candidate.octaveFromSa) < Math.abs(best.octaveFromSa)) {
      best = candidate;
    } else if (
      Math.abs(candidate.octaveFromSa) === Math.abs(best.octaveFromSa) &&
      note.isAlternative !== true
    ) {
      // Далі — основне прочитання, а не альтернативне: альтернативу гравець
      // обирає свідомо, вона не типова.
      best = candidate;
    }
  }
  return best;
}

function readoutForNote(note: TuningNote, frequencyHz: number, saHz: number): SwaraReadout | null {
  if (!(note.frequencyHz > 0)) return null;
  const rawCents = 1200 * Math.log2(frequencyHz / note.frequencyHz);
  const octaveShift = Math.round(rawCents / 1200);
  const centsOff = rawCents - octaveShift * 1200;
  const targetHz = note.frequencyHz * Math.pow(2, octaveShift);
  return {
    swara: note.degree,
    register: swaraRegister(targetHz, saHz),
    centsOff,
    targetHz,
    octaveFromSa: octaveShift,
  };
}

/** Один рядок для показу: «tivra Ma · мадгʼя · −4 ¢». */
export function formatSwaraReadout(readout: SwaraReadout): string {
  // Знак беремо від округленого значення, щоб не було «−0 ¢».
  const rounded = Math.round(readout.centsOff);
  const sign = rounded > 0 ? '+' : rounded < 0 ? '−' : '±';
  const cents = Math.abs(rounded).toFixed(0);
  return `${swaraDisplayName(readout.swara)} · ${registerName(readout.register)} · ${sign}${cents} ¢`;
}
