import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('..', import.meta.url));
const board = readFileSync(`${root}/docs/COORDINATION.md`, 'utf8');

/**
 * Дошка координації — це механізм, а не щоденник.
 *
 * Коли рядок висить у стані «у роботі» після того, як роботу злили, він бреше
 * двом людям одразу: тому, хто думає, що область зайнята, і тому, хто думає,
 * що вона вільна. 2026-12-04 на дошці було двадцять таких рядків — вісім із них
 * мої, завершені й злиті.
 */
describe('Coordination board', () => {
  const rows = board
    .split('\n')
    .filter((line) => line.startsWith('|'))
    .map((line) => line.split('|').map((cell) => cell.trim()))
    .filter((cells) => cells.length >= 6);

  const dataRows = rows.filter((cells) => cells[1] && cells[4]);

  it('has a status for every row', () => {
    const missing = dataRows.filter((cells) => !cells[4]);
    expect(missing.map((cells) => cells[1])).toEqual([]);
  });

  it('names a PR or issue for every row that is still in progress', () => {
    // «У роботі» без номера — це обіцянка без сліду: ніхто не може перевірити,
    // чи вона ще діє.
    const vague = dataRows
      .filter((cells) => cells[4].includes('у роботі'))
      .filter((cells) => !/#\d+/.test(cells[4]));
    expect(vague.map((cells) => cells[1])).toEqual([]);
  });

  it('keeps finished work out of the in-progress state', () => {
    // A merged PR mentioned in the status is proof the row is finished.
    const contradictory = dataRows
      .filter((cells) => cells[4].includes('у роботі'))
      .filter((cells) => /злит|merged|готово/.test(cells[4]));
    expect(contradictory.map((cells) => cells[1])).toEqual([]);
  });
});
