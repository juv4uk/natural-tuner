/**
 * Симуляція аплікатури: усі можливі комбінації отворів і що з них виходить.
 *
 *   npx vite-node scripts/bansax-fingering-simulation.ts
 *
 * Нічого не вигадано: геометрія — та сама, що в `scripts/octave-hole-plan.ts`,
 * розкладка отворів — з `firstOpenHolePositions` (модель Hoekje/Benade), висота
 * аплікатури — з `toneHoleFrequency` («перший відкритий отвір задає чверть хвилі»).
 *
 * Скрипт навмисно показує й те, що ці дві моделі не сходяться між собою.
 */

import { firstOpenHolePositions, openEndCorrection, TWELVE_DEGREE_5_LIMIT } from '../src/core/bore';
import {
  effectiveLengthForFrequency,
  toneHoleFrequency,
  tubeFundamentalFrequency,
} from '../src/core/register-vent';

/**
 * Розміри екземпляра. Типові значення — з плану октавного отвору, але кожне можна
 * перебити з командного рядка, щоб прогнати нові виміри без правки коду:
 *
 *   npx vite-node scripts/bansax-fingering-simulation.ts --lowest 181.4 --bore 24.8
 *   npx vite-node scripts/bansax-fingering-simulation.ts --neck 96 --tube 452
 *
 * `--neck` і `--tube` поки що лише друкуються: модель вважає канал суцільним, тож
 * вкорочення перехідника входить у неї тільки через виміряну найнижчу ноту.
 */
function arg(name: string, fallback: number): number {
  const index = process.argv.indexOf(`--${name}`);
  if (index === -1) return fallback;
  const value = Number(process.argv[index + 1]);
  if (!Number.isFinite(value) || value <= 0) {
    throw new RangeError(`Аргумент --${name} мусить бути додатним числом.`);
  }
  return value;
}

const BORE_MM = arg('bore', 25.2);
const WALL_MM = arg('wall', 4);
const FRONT_HOLE_MM = arg('hole', 12);
const MEASURED_LOWEST_HZ = arg('lowest', 177.5);
const NECK_MM = arg('neck', 110);
const TUBE_MM = arg('tube', 440);

const cents = (a: number, b: number): number => 1200 * Math.log2(a / b);

const effectiveLengthMm = effectiveLengthForFrequency(MEASURED_LOWEST_HZ);
// Фізичний канал коротший за ефективну довжину на поправку відкритого торця:
// модель вимагає L_phys + поправка ≈ L_eff, інакше геометрія суперечлива.
const physicalLengthMm = effectiveLengthMm - openEndCorrection(BORE_MM / 2 / 1000) * 1000;

const positions = firstOpenHolePositions({
  fundamentalHz: MEASURED_LOWEST_HZ,
  ratios: TWELVE_DEGREE_5_LIMIT,
  geometry: {
    boreRadiusM: BORE_MM / 2 / 1000,
    holeDiameterM: FRONT_HOLE_MM / 1000,
    wallThicknessM: WALL_MM / 1000,
    physicalBoreLengthM: physicalLengthMm / 1000,
  },
});

// Відстань від язичка = ефективна довжина мінус координата від відкритого торця.
const holes = positions
  .filter((position) => position.ratio.numerator !== 1 || position.ratio.denominator !== 1)
  .map((position) => ({
    label: position.label,
    fromReedMm: effectiveLengthMm - position.fromOpenEndM * 1000,
    frequencyHz: position.frequencyHz,
  }))
  .sort((a, b) => a.fromReedMm - b.fromReedMm);

console.log('== Геометрія ==');
console.log(`  канал ${BORE_MM} мм, стінка ${WALL_MM} мм, отвір ${FRONT_HOLE_MM} мм`);
console.log(`  найнижча нота ${MEASURED_LOWEST_HZ} Гц → ефективна довжина ${effectiveLengthMm.toFixed(1)} мм`);
console.log(`  фізичний канал ${physicalLengthMm.toFixed(1)} мм (ефективна мінус поправка торця)`);
console.log(`  перехідник ${NECK_MM} мм + труба ${TUBE_MM} мм = ${(NECK_MM + TUBE_MM).toFixed(1)} мм фізично`);
console.log(`  отворів у розкладці: ${holes.length}`);

// Дуодецима — третя гармоніка закрито-відкритої труби. Якщо вона чиста, канал
// поводиться як циліндричний, і регістровий отвір доречний на третині довжини.
const twelfthHz = MEASURED_LOWEST_HZ * 3;
console.log(`\n  чиста дуодецима від ${MEASURED_LOWEST_HZ} Гц була б ${twelfthHz.toFixed(1)} Гц`);
console.log(`  (рівно 3:1, тобто ${(1200 * Math.log2(3)).toFixed(3)} ¢)`);

console.log('\n== Отвори (від язичка) ==');
for (const hole of holes) {
  console.log(
    `  ${hole.label.padEnd(6)} ${hole.fromReedMm.toFixed(1).padStart(7)} мм ` +
      `${hole.frequencyHz.toFixed(2).padStart(8)} Гц`,
  );
}

// Усі комбінації: біт i = отвір i відкритий. Отвори відсортовані від язичка.
const total = 2 ** holes.length;
const byPitch = new Map<number, string[]>();
// Усі закриті — це не «отвір на кінці», а чвертьхвильовий тон усього каналу.
const fundamental = tubeFundamentalFrequency(effectiveLengthMm);

for (let mask = 0; mask < total; mask += 1) {
  // Перший відкритий отвір від язичка задає довжину хвилі.
  let firstOpen = -1;
  for (let index = 0; index < holes.length; index += 1) {
    if ((mask & (1 << index)) !== 0) {
      firstOpen = index;
      break;
    }
  }
  const frequency =
    firstOpen === -1
      ? fundamental
      : toneHoleFrequency(effectiveLengthMm, holes[firstOpen]!.fromReedMm);
  const key = Math.round(frequency * 100) / 100;
  const list = byPitch.get(key) ?? [];
  list.push(mask.toString(2).padStart(holes.length, '0'));
  byPitch.set(key, list);
}

const pitches = [...byPitch.entries()].sort((a, b) => a[0] - b[0]);

console.log('\n== Результат ==');
console.log(`  усього аплікатур: ${total}`);
console.log(`  різних висот:     ${pitches.length}`);
console.log(`  тобто ${total} комбінацій дають ${pitches.length} нот — решта дублікати`);

console.log('\n== Скільки аплікатур на одну ноту ==');
for (const [frequency, masks] of pitches) {
  const offset = cents(frequency, MEASURED_LOWEST_HZ);
  console.log(
    `  ${frequency.toFixed(2).padStart(8)} Гц ${offset.toFixed(1).padStart(8)} ¢  ` +
      `аплікатур: ${String(masks.length).padStart(4)}`,
  );
}

const largest = Math.max(...pitches.map(([, masks]) => masks.length));
console.log(`\n  найбільша група: ${largest} аплікатур на одну й ту саму ноту`);

console.log('\n== Дві моделі репозиторію не сходяться ==');
console.log('  отвір   ціль розкладки   висота аплікатури   різниця');
const sortedPitches = pitches.map(([frequency]) => frequency);
// Отвори відсортовані від язичка: найближчий дає найвищу ноту, тому пари йдуть
// назустріч — інакше таблиця зіставляла б високий отвір із низькою нотою.
for (const [index, hole] of holes.entries()) {
  const produced = sortedPitches[holes.length - index];
  if (produced === undefined) break;
  const gap = cents(produced, hole.frequencyHz);
  console.log(
    `  ${hole.label.padEnd(6)} ${hole.frequencyHz.toFixed(2).padStart(13)} Гц ` +
      `${produced.toFixed(2).padStart(16)} Гц ${gap.toFixed(1).padStart(8)} ¢`,
  );
}
console.log('\n  Розкладка отворів рахувалась моделлю Hoekje/Benade (з поправкою на');
console.log('  зменшення довжини отвором), а висота аплікатури — простою моделлю');
console.log('  «перший відкритий отвір = чверть хвилі». Це різні моделі, і вони');
console.log('  розходяться тим сильніше, чим ближче отвір до язичка.');

console.log('\n== Кроки між сусідніми нотами ==');
const offsets = pitches.map(([frequency]) => cents(frequency, MEASURED_LOWEST_HZ));
const steps: number[] = [];
for (let index = 1; index < offsets.length; index += 1) {
  steps.push(offsets[index]! - offsets[index - 1]!);
}
const widest = Math.max(...steps);
const narrowest = Math.min(...steps);
console.log(`  найвужчий ${narrowest.toFixed(1)} ¢, найширший ${widest.toFixed(1)} ¢`);
console.log(
  `  півтон = 100 ¢, тож ${widest > 150 ? 'є пропуски, які аплікатура не закриває' : 'пропусків немає'}`,
);
