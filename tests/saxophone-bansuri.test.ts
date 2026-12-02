import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('..', import.meta.url));
const html = readFileSync(`${root}/index.html`, 'utf8');
const css = readFileSync(`${root}/src/styles.css`, 'utf8');

describe('Saxophone-Bansuri instrument dossier', () => {
  it('provides a native collapsed disclosure section before the tuner', () => {
    const detailsStart = html.indexOf('<details id="saxophone-bansuri"');
    const summaryStart = html.indexOf('<summary class="instrument-summary">');
    const closeDetails = html.indexOf('</details>', detailsStart);
    const tunerStart = html.indexOf('<section class="panel tuner-panel"');

    expect(detailsStart).toBeGreaterThan(-1);
    expect(summaryStart).toBeGreaterThan(detailsStart);
    expect(closeDetails).toBeGreaterThan(summaryStart);
    expect(tunerStart).toBeGreaterThan(closeDetails);
    expect(html.slice(detailsStart, summaryStart)).not.toMatch(/\sopen(?:\s|>)/);
    expect(html).toContain('aria-labelledby="saxophone-bansuri-title"');
    expect(html).toContain('id="saxophone-bansuri-title"');
  });

  it('records the current construction without confusing physical and acoustic length', () => {
    for (const fact of [
      'PE100',
      '25,2 мм',
      '44 см',
      '11 см',
      '55 см',
      'не є акустичною довжиною',
      'Теноровий саксофонний мундштук',
      'Вигнутий перехідник',
    ]) {
      expect(html).toContain(fact);
    }
  });

  it('marks the nine-hole layout as a proposal and distinguishes it from Ghosh’s original bansuri', () => {
    for (const fact of [
      '6 передніх',
      '2 задні',
      '1 нижній',
      '9 запланованих отворів',
      'ще не просвердлен',
      'Паннала́ла Ґоша',
      'не класична семиотворна аплікатура',
    ]) {
      expect(html).toContain(fact);
    }
  });

  it('separates tuning targets from user-reported acoustic observations', () => {
    for (const fact of [
      'A4 = 432 Гц',
      'F♯3 = 180 Гц',
      'G3 = 194,4 Гц',
      '27/25',
      '169',
      '475',
      '677',
      '170–171',
      '470–474',
      '670–674',
      '177–178',
      '478–482',
      '702–709',
      'спостереження, а не підтверджений механізм',
    ]) {
      expect(html).toContain(fact);
    }
    expect(html).toContain('не є третьою гармонікою');
  });

  it('documents a safe experimental sequence without inventing tone-hole positions', () => {
    for (const fact of [
      'контрольну конфігурацію без отворів',
      'не визначені',
      'один пілотний отвір',
      'не змінювати одночасно кілька параметрів',
      'YIN',
      'MPM',
      'FFT',
    ]) {
      expect(html).toContain(fact);
    }
  });

  it('records the three-octave research goal and flags the unresolved length history', () => {
    for (const fact of [
      '1360 Гц',
      '1440 Гц',
      'три октави',
      'Довгострокова ціль',
      '45 см',
      '2–2,1 см',
      '8 мм',
      'не складаються в одну підтверджену довжину',
      'Перед свердлінням повторно виміряти прямий корпус',
    ]) {
      expect(html).toContain(fact);
    }
  });

  it('explains reed-pipe resonances, the 1:4 observation, and quarter-wave length limits', () => {
    for (const fact of [
      '1:3:5:7',
      '177,5 Гц',
      '705,5 Гц',
      '3 × 177,5 = 532,5 Гц',
      '47,70 см',
      '48,37 см',
      'не фізичний розмір для обрізання',
      'Бічний отвір має власну інерцію',
      'по одному',
      'SAXOPHONE_BANSURI_ACOUSTIC_METHOD.md',
    ]) {
      expect(html).toContain(fact);
    }
  });

  it('describes Ghosh’s seventh hole as a break-avoidance option, not a universal low-note hole', () => {
    expect(html).toContain('сьомий отвір його флейти давав варіанти обходити регістровий перелом');
    expect(html).toContain('універсальної координати чи єдиного нотного призначення джерело не встановлює');
    expect(html).not.toContain('додатковий нижній отвір дає змогу виконувати нижчий Teevra Madhyam');
    expect(html).toContain('INDIAN_BANSURI_HYBRID_RESEARCH.md');
  });

  it('shows a clear expand/collapse affordance on mobile and desktop', () => {
    expect(css).toContain('.instrument-summary::after');
    expect(css).toContain('.instrument-panel[open] .instrument-summary::after');
  });
});
