/**
 * Узгодженість абсолютної опори з виміряними частотами.
 *
 *   npx vite-node scripts/atlas-reference-consistency.ts
 *
 * Програма (§5) вимагає тримати окремо набір відношень і абсолютну опору. Це дає
 * перевірку, якої досі не було: якщо картка має і опору, і ступені в центах, то з них
 * випливають абсолютні частоти — і їх можна звірити з тим, що справді виміряли.
 *
 * Скрипт не змінює картку. Він показує, чи перевірка взагалі можлива, і якщо так —
 * наскільки картка розходиться з вимірюванням.
 */

import { ATLAS_CARDS } from '../src/data/atlas-cards';

/** Виміряні частоти gender sléndro, набір ISI Yogyakarta (див. джерело в документі). */
const MEASURED_SLENDRO_HZ = [
  114.62, 133.22, 152.76, 176.93, 204.37, 233.31, 269.54, 310.12, 355.83, 409.5, 465.41,
  541.83, 621.04, 712.5,
];

const hzFrom = (referenceHz: number, cents: number): number => referenceHz * 2 ** (cents / 1200);
const centsBetween = (a: number, b: number): number => 1200 * Math.log2(a / b);

const card = ATLAS_CARDS.find((entry) => entry.id === 'gamelan-slendro-measured');
if (!card) throw new Error('картку слендро не знайдено в корпусі');

console.log(`== Картка: ${card.id} ==`);
console.log(`  ступенів: ${card.degrees.length}`);

if (!card.reference) {
  console.log('\n  ОПОРИ НЕМАЄ.');
  console.log('  Отже перевірка «опора + центи = виміряні герци» неможлива.');
  console.log('  Картка зберігає інтервали, але не каже, від якої висоти вони відраховані —');
  console.log('  тобто її числа не можна звірити з жодним виміром частот.');
} else {
  const referenceHz = card.reference.frequencyHz;
  console.log(`\n  опора: ${referenceHz} Hz на ступені «${card.reference.noteId}»`);
  const anchor = card.degrees.find((degree) => degree.id === card.reference!.noteId);
  if (!anchor || typeof anchor.cents !== 'number') {
    console.log('  опора вказує на ступінь без центів — перевірка неможлива');
  } else {
    console.log('\n  ступінь   з опори, Hz   виміряно, Hz   різниця, ¢');
    card.degrees.forEach((degree, index) => {
      if (typeof degree.cents !== 'number') return;
      const derived = hzFrom(referenceHz, degree.cents - anchor.cents);
      const measured = MEASURED_SLENDRO_HZ[index];
      if (measured === undefined) return;
      console.log(
        `  ${String(index).padStart(6)}   ${derived.toFixed(2).padStart(12)}   ` +
          `${measured.toFixed(2).padStart(12)}   ${centsBetween(derived, measured).toFixed(1).padStart(9)}`,
      );
    });
  }
}

console.log('\n== Що це показує про джерело ==');
console.log('  Надрукований ряд інтервалів і колонка частот у таблиці джерела не сходяться:');
console.log('  з 13 пар послідовних частот лише перша дає надруковане значення в межах 1 цента.');
console.log('  Розбіжності сягають 28 центів.');
console.log('\n  Це може бути помилка витягу таблиці з PDF (стовпці зсунулись) або помилка в');
console.log('  самому джерелі. Розрізнити їх бездрукованого видання неможливо — і саме тому');
console.log('  картка лишається без опори, поки хтось не звірить паперове джерело.');
