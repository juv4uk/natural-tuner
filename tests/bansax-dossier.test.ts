import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('..', import.meta.url));
const html = readFileSync(`${root}/index.html`, 'utf8');
const css = readFileSync(`${root}/src/styles.css`, 'utf8');
const passport = readFileSync(`${root}/docs/BANSAX.md`, 'utf8');

describe('Bansax instrument dossier', () => {
  it('provides a native collapsed disclosure section before the tuner', () => {
    const detailsStart = html.indexOf('<details id="bansax-dossier"');
    const summaryStart = html.indexOf('<summary class="instrument-summary">');
    const closeDetails = html.indexOf('</details>', detailsStart);
    const tunerStart = html.indexOf('<section class="panel tuner-panel"');

    expect(detailsStart).toBeGreaterThan(-1);
    expect(summaryStart).toBeGreaterThan(detailsStart);
    expect(closeDetails).toBeGreaterThan(summaryStart);
    expect(tunerStart).toBeGreaterThan(closeDetails);
    expect(html.slice(detailsStart, summaryStart)).not.toMatch(/\sopen(?:\s|>)/);
    expect(html).toContain('aria-labelledby="bansax-dossier-title"');
    expect(html).toContain('id="bansax-dossier-title"');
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

  it('keeps both thumbs as supports and defers rear thumb holes from the baseline', () => {
    const facts = [
      '6 передніх',
      '0 задніх отворів під великі пальці',
      'Обидва великі пальці залишаються опорами корпуса',
      '1 нижній',
      'Окрема гіпотеза',
      'ще не просвердлений',
      'один верхній thumb-hole',
      'BANSAX_THUMB_HOLES_RESEARCH.md',
      'Ґоша',
    ];
    expect(facts.every((fact) => html.includes(fact))).toBe(true);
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
      'не є третьою гармонікою',
    ]) {
      expect(html).toContain(fact);
    }
  });

  it('documents a safe experimental sequence without inventing tone-hole positions', () => {
    for (const fact of [
      'контрольну конфігурацію без отворів',
      'Жоден додатковий отвір Бансакса поки не затверджений для свердління.',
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
      'BANSAX_ACOUSTIC_METHOD.md',
    ]) {
      expect(html).toContain(fact);
    }
  });

  it('does not assign the open-open half-length octave rule to the closed reed bore', () => {
    const sectionStart = passport.indexOf('### Октава і дванадцята — різні отвори');
    const sectionEnd = passport.indexOf('## План аплікатури', sectionStart);
    const section = passport.slice(sectionStart, sectionEnd);
    expect(
      sectionStart >= 0 &&
      sectionEnd > sectionStart &&
      !/\|\s*октава\s*\|\s*≈ половина робочої довжини/.test(section) &&
      /першої та третьої мод однакові/.test(section) &&
      /не є чистим засобом перемикання на октаву/.test(section),
    ).toBe(true);
  });

  it('shows a clear expand/collapse affordance on mobile and desktop', () => {
    expect(css).toContain('.instrument-summary::after');
    expect(css).toContain('.instrument-panel[open] .instrument-summary::after');
  });
});
