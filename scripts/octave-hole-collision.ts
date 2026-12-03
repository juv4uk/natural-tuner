/**
 * Чи не сідає октавний отвір на тонові.
 *
 *   npx vite-node scripts/octave-hole-collision.ts
 */
import { effectiveLengthFromFundamental, firstOpenHolePositions, openEndCorrection } from '../src/core/bore';
import { octaveToneHoleFromReedMm } from '../src/core/register-vent';

// Беремо довжину з самого модуля, інакше його власна перевірка узгодженості
// відхиляє число: фізична й ефективна довжини мусять збігатися для моделі.
// Ефективна довжина включає поправку на відкритий торець, тому фізична труба
// мусить бути коротшою саме на неї — інакше власна перевірка модуля відхиляє вхід.
const effectiveLengthM = effectiveLengthFromFundamental(177.5);
const physicalBoreLengthM = effectiveLengthM - openEndCorrection(0.0126);
const geometry = {
  boreRadiusM: 0.0126,
  holeDiameterM: 0.008,
  wallThicknessM: 0.0034,
  physicalBoreLengthM,
};

// Мажорна гама від основної ноти: тон-тон-півтон-тон-тон-тон.
const ratios = [
  { label: '2', numerator: 9, denominator: 8 },
  { label: '3', numerator: 5, denominator: 4 },
  { label: '4', numerator: 4, denominator: 3 },
  { label: '5', numerator: 3, denominator: 2 },
  { label: '6', numerator: 5, denominator: 3 },
  { label: '7', numerator: 15, denominator: 8 },
];

const holes = firstOpenHolePositions({ fundamentalHz: 177.5, ratios, geometry });
console.log('Отвір | Від відкритого торця, мм | Від тростини, мм');
const lengthMm = physicalBoreLengthM * 1000;
for (const hole of holes) {
  const fromOpen = hole.idealFromOpenEndM * 1000;
  console.log(`  ${hole.label.padEnd(3)} | ${fromOpen.toFixed(1).padStart(22)} | ${(lengthMm - fromOpen).toFixed(1).padStart(16)}`);
}

const octave = octaveToneHoleFromReedMm(lengthMm);
console.log(`\nОктавний отвір: ${octave.toFixed(1)} мм від тростини, ${(lengthMm - octave).toFixed(1)} мм від торця`);

const nearest = holes
  .map((h) => ({ label: h.label, gap: Math.abs(lengthMm - h.idealFromOpenEndM * 1000 - octave) }))
  .sort((a, b) => a.gap - b.gap)[0];
console.log(`Найближчий тоновий отвір: ${nearest.label}, на відстані ${nearest.gap.toFixed(1)} мм`);
// Поріг — між краями, а не між центрами: 8-міліметрові отвори з 15,9 мм між
// центрами лишають 7,9 мм матеріалу. Тісно, але не накладання.
const edgeGap = nearest.gap - 8;
console.log(
  edgeGap < 5
    ? `⚠ НАКЛАДАННЯ: ${edgeGap.toFixed(1)} мм між краями`
    : `✓ місце є: ${edgeGap.toFixed(1)} мм між краями (тісно, але не накладання)`,
);
