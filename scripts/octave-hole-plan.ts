/**
 * Drill plan for the octave hole under the left thumb.
 *
 *   npx vite-node scripts/octave-hole-plan.ts            # measured 177.5 Hz
 *   npx vite-node scripts/octave-hole-plan.ts 190        # another measurement
 *
 * Run it with the tuner reading in hand, not from memory: the position follows the
 * measured lowest note, and the instrument's own documents disagree about its length.
 */
import { effectiveLengthForFrequency, octaveHoleGeometry } from '../src/core/register-vent';

const BORE_MM = 25.2;
const WALL_MM = 4;
const MOUTHPIECE_MM = 110;
const TUBE_MM = 440;
const MEASURED_LOWEST_HZ = 177.5;

const noteNames = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const nameOf = (frequencyHz: number): string => {
  const midi = Math.round(69 + 12 * Math.log2(frequencyHz / 440));
  return `${noteNames[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
};

function plan(lowestHz: number): void {
  const effectiveLengthMm = effectiveLengthForFrequency(lowestHz);
  const hole = octaveHoleGeometry({
    boreDiameterMm: BORE_MM,
    wallThicknessMm: WALL_MM,
    effectiveLengthMm,
    frontHoleDiameterMm: 12,
  });
  const belowJoint = hole.fromReedMm - MOUTHPIECE_MM;
  const onTube = belowJoint > 0 && belowJoint < TUBE_MM;

  console.log(`\nНайнижча нота ${lowestHz} Гц (${nameOf(lowestHz)}), канал ${BORE_MM} мм`);
  console.log(`  ефективна довжина      ${effectiveLengthMm.toFixed(1)} мм`);
  console.log(`  отвір на L/2           ${hole.fromReedMm.toFixed(1)} мм від кінчика язичка`);
  console.log(`  це                     ${belowJoint.toFixed(1)} мм нижче стику ${onTube ? '' : '— ПОЗА ТРУБОЮ'}`);
  console.log(`  діаметр                від ${hole.minimumDiameterMm.toFixed(1)} до ${hole.fullVentDiameterMm.toFixed(1)} мм`);
  console.log(`  дасть ноту             ${hole.octaveFrequencyHz.toFixed(1)} Гц (${nameOf(hole.octaveFrequencyHz)})`);
  console.log(`  передній отвір 12 мм   ${hole.frontHolesAreComparable ? 'достатній' : 'на 5 % нижче порогу — октава сяде низько'}`);
}

const fromArguments = process.argv.slice(2).filter((value) => Number.isFinite(Number(value)));
if (fromArguments.length > 0) {
  for (const value of fromArguments) plan(Number(value));
} else {
  plan(MEASURED_LOWEST_HZ);
  console.log('\nЯкщо вимір інший, передайте його аргументом:  npx vite-node scripts/octave-hole-plan.ts 190');
}
