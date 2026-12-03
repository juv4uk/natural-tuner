/**
 * Prints how uneven each profile's octave actually is, and how far the even dial
 * drifts from the real pitches.
 *
 *   npx vite-node scripts/step-map-report.ts
 */
import { buildProfilesById } from '../src/data/profiles';
import { dialSpacingError, stepMap } from '../src/core/step-map';

for (const referenceA4Hz of [432]) {
  const profiles = buildProfilesById(referenceA4Hz);
  for (const [id, profile] of profiles) {
    const notes = profile.notes.map((n) => ({ label: n.label, frequencyHz: n.frequencyHz }));
    if (notes.length < 3) continue;
    const map = stepMap(notes);
    const drift = dialSpacingError(notes);
    const worst = drift.reduce((a, b) => (Math.abs(b.errorCents) > Math.abs(a.errorCents) ? b : a));
    console.log(
      `A4=${referenceA4Hz} · ${id} · ${notes.length} нот\n` +
        `  кроки: ${map.narrowestCents.toFixed(1)}…${map.widestCents.toFixed(1)} ¢, розкид ${map.spreadCents.toFixed(1)} ¢, рівномірно: ${map.isEven ? 'так' : 'ні'}\n` +
        `  найбільший зсув рівного діала: ${worst.errorCents.toFixed(1)} ¢ біля ${worst.label}`,
    );
  }
}
