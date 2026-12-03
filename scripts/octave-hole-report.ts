/**
 * Numbers for an octave hole under the left thumb.
 *
 *   npx vite-node scripts/octave-hole-report.ts
 */
import {
  effectiveLengthForFrequency,
  octaveToneHoleFromReedMm,
  toneHoleFrequency,
  tubeFundamentalFrequency,
  ventGeometry,
  ventPositions,
} from '../src/core/register-vent';

const BORE_MM = 25.2;
const WALL_MM = 3.4;

for (const [label, lengthMm] of [
  ['L_eff з 177,5 Гц', 483],
  ['фізична довжина 550 мм', 550],
] as [string, number][]) {
  const f0 = tubeFundamentalFrequency(lengthMm);
  const hole = octaveToneHoleFromReedMm(lengthMm);
  const vent = ventGeometry({
    boreDiameterMm: BORE_MM,
    wallThicknessMm: WALL_MM,
    effectiveLengthMm: lengthMm,
  });
  const twelfth = ventPositions(lengthMm)[0];

  console.log(`\n${label}: L = ${lengthMm} мм, основа ${f0.toFixed(1)} Гц`);
  console.log(`  октавний отвір: ${hole.toFixed(0)} мм від тростини, ${(lengthMm - hole).toFixed(0)} мм від відкритого торця`);
  console.log(`  модель дає ${toneHoleFrequency(lengthMm, hole).toFixed(1)} Гц = ${(toneHoleFrequency(lengthMm, hole) / f0).toFixed(2)}× основи`);
  console.log(`  вентильний діаметр: ${vent.diameterMm.toFixed(1)} мм (${(vent.fractionOfBore * 100).toFixed(0)} % каналу); стеля ${vent.ceilingDiameterMm.toFixed(1)} мм`);
  console.log(`  дванадцята для порівняння: ${twelfth.fromReedMm.toFixed(0)} мм від тростини`);
}

console.log(`\nДля основи 190 Гц: L_eff = ${effectiveLengthForFrequency(190).toFixed(0)} мм`);
