/**
 * Аудит наявного корпусу карток проти моделі v2.
 *
 *   npx vite-node scripts/atlas-corpus-audit.ts
 *
 * План етапу 2 вимагає перевіряти модель даних **на реальних наборах**, а не на вигаданих
 * прикладах. Цей скрипт проходить усі картки з `src/data/atlas-cards.ts` і показує, скільки
 * з них модель описує, а скільки — ні, і чому саме.
 */

import { ATLAS_CARDS } from '../src/data/atlas-cards';
import { validateCard } from '../src/core/atlas-card';

const total = ATLAS_CARDS.length;

const withConstruction = ATLAS_CARDS.filter((card) => Boolean(card.construction));
const withPitchModel = ATLAS_CARDS.filter((card) => (card.pitchModel?.length ?? 0) > 0);
const withEvidence = ATLAS_CARDS.filter((card) => Boolean(card.evidence));
const withReference = ATLAS_CARDS.filter((card) => Boolean(card.reference));

console.log(`== Корпус: ${total} карток ==`);
console.log(`  з construction:  ${withConstruction.length}`);
console.log(`  з pitchModel:    ${withPitchModel.length}`);
console.log(`  з evidence:      ${withEvidence.length}`);
console.log(`  з reference:     ${withReference.length}`);

const problemsByPath = new Map<string, number>();
const cardsWithProblems: string[] = [];
for (const card of ATLAS_CARDS) {
  const problems = validateCard(card);
  if (problems.length === 0) continue;
  cardsWithProblems.push(card.id);
  for (const problem of problems) {
    const key = problem.path.replace(/\[\d+\]/g, '[]');
    problemsByPath.set(key, (problemsByPath.get(key) ?? 0) + 1);
  }
}

console.log(`\n== Перевірка карток ==`);
console.log(`  без зауважень: ${total - cardsWithProblems.length}`);
console.log(`  із зауваженнями: ${cardsWithProblems.length}`);

if (problemsByPath.size > 0) {
  console.log('\n  зауваження за полем:');
  for (const [path, count] of [...problemsByPath.entries()].sort((a, b) => b[1] - a[1])) {
    console.log(`    ${path.padEnd(28)} ${count}`);
  }
}

console.log('\n== Що модель v2 дозволяє сказати про наявні картки ==');
const methods = new Map<string, number>();
for (const card of ATLAS_CARDS) {
  if (!card.construction) continue;
  const method = card.construction.method;
  methods.set(method, (methods.get(method) ?? 0) + 1);
}
for (const [method, count] of [...methods.entries()].sort((a, b) => b[1] - a[1])) {
  console.log(`  method «${method}»: ${count}`);
}

const withoutStructure = ATLAS_CARDS.filter(
  (card) => !card.construction && (card.pitchModel?.length ?? 0) === 0,
);
console.log(
  `\n  карток без жодного структурного опису: ${withoutStructure.length}` +
    (withoutStructure.length > 0 ? ` — ${withoutStructure.map((c) => c.id).join(', ')}` : ''),
);

if (withoutStructure.length > 0) {
  console.log(
    '\n  Це не помилка даних, а межа моделі: ADR вимагає «хоча б один структурний опис»,\n' +
      '  але ці картки описують системи, для яких структурного опису в джерелі немає.',
  );
}
