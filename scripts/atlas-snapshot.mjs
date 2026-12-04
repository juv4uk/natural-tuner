#!/usr/bin/env node
/**
 * Знімок корпусу карток для сторінки-візуалізації.
 *
 * Сторінка `prototypes/atlas.html` відкривається як файл, без збірки, тож не
 * може імпортувати TypeScript. Тому дані вбудовуються в неї знімком — і саме
 * тому знімок мусить перевірятися тестом, інакше він тихо розійдеться з
 * джерелом.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { ATLAS_CARDS } from '../src/data/atlas-cards.ts';
import { centsFromRatio } from '../src/core/atlas-card.ts';

const PAGE = new URL('../prototypes/atlas.html', import.meta.url);
const START = '/* ATLAS-SNAPSHOT:START */';
const END = '/* ATLAS-SNAPSHOT:END */';

export function snapshot() {
  return ATLAS_CARDS.map((card) => ({
    id: card.id,
    name: card.names.uk,
    native: card.names.native ?? null,
    construction: card.construction.method,
    evidence: card.evidence ?? {},
    degrees: card.degrees
      .map((degree) => ({
        id: degree.id,
        label: degree.label,
        cents: degree.ratio ? centsFromRatio(degree.ratio) : (degree.cents ?? null),
        ratio: degree.ratio ? `${degree.ratio.numerator}/${degree.ratio.denominator}` : null,
      }))
      .filter((degree) => degree.cents !== null),
    withoutPitch: card.degrees.filter((degree) => !degree.ratio && typeof degree.cents !== 'number')
      .length,
  }));
}

const json = JSON.stringify(snapshot(), null, 2);

if (process.argv.includes('--write')) {
  const html = readFileSync(PAGE, 'utf8');
  // Маркери містять `/*` і `*`, які в регулярному виразі є метасимволами.
  // Тому ріжемо рядок за індексами, а не регуляркою: помилка тут тихо лишає
  // сторінку з порожнім знімком.
  const from = html.indexOf(START);
  const to = html.indexOf(END);
  if (from === -1 || to === -1) throw new Error('маркерів знімка немає у сторінці');
  const next =
    html.slice(0, from) + `${START}\nconst ATLAS = ${json};\n` + html.slice(to);
  writeFileSync(PAGE, next);
  console.log('знімок записано:', ATLAS_CARDS.length, 'карток');
} else {
  process.stdout.write(json);
}
