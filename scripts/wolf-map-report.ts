/**
 * Prints the wolf map for the profiles in the app: which pairs sit exactly on a
 * simple ratio, which drift, and how fast the worst ones beat.
 *
 *   npx vite-node scripts/wolf-map-report.ts
 */
import { buildProfilesById } from '../src/data/profiles';
import { beatingBetween, wolfMap } from '../src/core/beating';

for (const referenceA4Hz of [432, 440]) {
  const profiles = buildProfilesById(referenceA4Hz);
  for (const [id, profile] of profiles) {
    const notes = profile.notes.map((n) => ({ label: n.label, frequencyHz: n.frequencyHz }));
    const map = wolfMap(notes);
    const worst = map.intervals.slice(0, 3).map((i) =>
      `${i.firstLabel}→${i.secondLabel} ${i.deviationCents >= 0 ? '+' : ''}${i.deviationCents.toFixed(1)}¢ (${i.nearestRatio})${i.beatHz ? `, ${i.beatHz.toFixed(1)} Гц` : ''}`,
    );
    console.log(`\nA4=${referenceA4Hz} · ${id} · ${notes.length} нот`);
    console.log(`  на простих відношеннях: ${map.purePairs} з ${map.intervals.length} пар`);
    console.log(`  найбільші відхилення: ${worst.join(' | ')}`);
  }
}

console.log('\nЧисте квінта A→E при 432:');
const fifth = beatingBetween(432, 648);
console.log(`  партикули в межах вікна: ${fifth.partials.length}, чутне биття: ${fifth.audible ? fifth.audible.beatHz.toFixed(2) + ' Гц' : 'немає'}`);
console.log(`  залишкова шорсткість: ${fifth.roughnessCount} пар у критичній смузі`);
console.log(`  те, що зараз показує панель інтервалів: ${(648 - 432).toFixed(2)} Гц — це різниця основ, не биття`);
