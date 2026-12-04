/**
 * Порівняння систем інтонування на числах.
 *
 *   npx vite-node scripts/atlas-comparison-report.ts
 */
import { compareSystems, sharedDegrees, type SystemDegrees } from '../src/core/atlas-compare';
import { buildProfilesById } from '../src/data/profiles';
import { centsFromRatio } from '../src/core/atlas-card';

const profiles = buildProfilesById(440);

function fromProfile(id: string): SystemDegrees | null {
  const profile = profiles.get(id);
  if (!profile) return null;
  const base = profile.notes[0]!.frequencyHz;
  return {
    id: profile.id,
    label: profile.name,
    degrees: profile.notes.map((note) => ({
      id: note.id,
      label: note.label,
      cents: 1200 * Math.log2(note.frequencyHz / base),
    })),
  };
}

const tet: SystemDegrees = {
  id: '12-tet',
  label: 'Рівномірна 12',
  degrees: Array.from({ length: 12 }, (_, index) => ({
    id: `tet-${index}`,
    label: `${index * 100} ¢`,
    cents: index * 100,
  })),
};

// 十二律: відношення 3ⁿ:2ᵐ, задокументовані першоджерелами (див. docs/CHINESE-TUNING.md).
const chineseLu: SystemDegrees = {
  id: 'shi-er-lu',
  label: '十二律 (三分損益)',
  degrees: [
    ['huangzhong', '黃鐘', 1, 1],
    ['linzhong', '林鐘', 3, 2],
    ['taicu', '太簇', 9, 8],
    ['nanlü', '南呂', 27, 16],
    ['guxian', '姑洗', 81, 64],
    ['yingzhong', '應鐘', 243, 128],
    ['ruibin', '蕤賓', 729, 512],
    ['dalü', '大呂', 2187, 2048],
    ['yize', '夷則', 6561, 4096],
    ['jiazhong', '夾鐘', 19683, 16384],
    ['wuyi', '無射', 59049, 32768],
    ['zhonglü', '仲呂', 177147, 131072],
  ].map(([id, label, numerator, denominator]) => ({
    id: id as string,
    label: label as string,
    cents: centsFromRatio({ numerator: numerator as number, denominator: denominator as number }),
  })),
};

const systems = [
  fromProfile('a-chromatic-5-limit'),
  fromProfile('c-major-pythagorean'),
  tet,
  chineseLu,
].filter((system): system is SystemDegrees => system !== null);

console.log('Системи:');
for (const system of systems) console.log(`  ${system.id}: ${system.degrees.length} ступенів`);

console.log('\nСпільні висоти (усі системи, допуск 25 ¢):');
for (const shared of sharedDegrees(systems, 25)) {
  console.log(`  ${shared.cents.toFixed(1).padStart(7)} ¢  у ${shared.systems.length} системах`);
}

console.log('\nПорівняння парами (допуск 25 ¢):');
for (let i = 0; i < systems.length; i += 1) {
  for (let j = i + 1; j < systems.length; j += 1) {
    const result = compareSystems(systems[i]!, systems[j]!, 25);
    console.log(
      `  ${systems[i]!.id} ↔ ${systems[j]!.id}: збігів ${result.matches.length}, ` +
        `середня ${result.meanGapCents.toFixed(1)} ¢, найгірша ${result.worstGapCents.toFixed(1)} ¢`,
    );
  }
}

console.log('\nДе розходяться великі терції:');
console.log(`  81/64 (піфагорійська) = ${centsFromRatio({ numerator: 81, denominator: 64 }).toFixed(2)} ¢`);
console.log(`  5/4  (чиста)          = ${centsFromRatio({ numerator: 5, denominator: 4 }).toFixed(2)} ¢`);
console.log(`  12-TET                = 400.00 ¢`);
console.log(
  `  розбіжність піфагорійська ↔ чиста = ${(centsFromRatio({ numerator: 81, denominator: 64 }) - centsFromRatio({ numerator: 5, denominator: 4 })).toFixed(2)} ¢`,
);

console.log('\nВідхилення 12-TET від чистих інтервалів:');
for (const [name, ratio] of [
  ['квінта 3/2', { numerator: 3, denominator: 2 }],
  ['кварта 4/3', { numerator: 4, denominator: 3 }],
  ['велика терція 5/4', { numerator: 5, denominator: 4 }],
  ['мала терція 6/5', { numerator: 6, denominator: 5 }],
] as const) {
  const just = centsFromRatio(ratio);
  const tetCents = Math.round(just / 100) * 100;
  console.log(`  ${name}: чиста ${just.toFixed(2)} ¢, 12-TET ${tetCents} ¢, різниця ${(tetCents - just).toFixed(2)} ¢`);
}
