import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('..', import.meta.url));
const html = readFileSync(`${root}/index.html`, 'utf8');
const main = readFileSync(`${root}/src/main.ts`, 'utf8');
const css = readFileSync(`${root}/src/styles.css`, 'utf8');

describe('Bore calculator panel', () => {
  it('declares every input the renderer reads', () => {
    for (const id of [
      'bore-fundamental',
      'bore-physical-length',
      'bore-diameter',
      'bore-hole-diameter',
      'bore-wall',
      'bore-temperature',
      'bore-rows',
      'bore-summary',
    ]) {
      expect(html, id).toContain(`id="${id}"`);
      expect(main, id).toContain(`'${id}'`);
    }
  });

  it('starts from the numbers that were actually measured', () => {
    // Frequency and diameters are reported prototype values; physical bore length is intentionally not guessed.
    expect(html).toMatch(/id="bore-fundamental"[^>]*value="177\.5"/);
    expect(html).toMatch(/id="bore-diameter"[^>]*value="25\.2"/);
    expect(html).toMatch(/id="bore-hole-diameter"[^>]*value="10"/);
    expect(html).toMatch(/id="bore-wall"[^>]*value="3\.4"/);
    expect(html).toMatch(/id="bore-temperature"[^>]*min="-50"[^>]*max="70"/);
    expect(html).toMatch(/id="bore-physical-length"[^>]*value=""/);
    expect(html).not.toMatch(/id="bore-physical-length"[^>]*value="55/);
  });

  it('recomputes on every input change, not only on load', () => {
    expect(main).toContain('renderBoreCalculator');
    expect(main).toMatch(/addEventListener\('input', renderBoreCalculator\)/);
    expect(main).toMatch(/renderBoreCalculator\(\);/);
  });

  it('says what it cannot do instead of looking authoritative', () => {
    const section = html.slice(html.indexOf('id="bore-title"'), html.indexOf('instrument-targets-title'));
    expect(section).toContain('не креслення');
    expect(section).toContain('Не свердліть основну трубу');
    expect(section).toContain('знімній герметичній пілотній втулці');
  });

  it('warns instead of printing rows when a hole is wider than the bore', () => {
    expect(main).toContain('Отвір не може бути ширшим за канал');
  });

  it('reports the model estimate and keeps it separate from measured physical bore', () => {
    expect(main).toContain('L_eff ≈');
    expect(main).toContain('фізичний bore');
    expect(html).toContain('role="status"');
  });

  it('enforces the documented temperature range and rejects a blank temperature', () => {
    expect(main).toContain('temperatureC >= -50 && temperatureC <= 70');
    expect(main).toContain('temperatureRaw.length > 0');
    expect(main).toContain('Температура має бути в межах −50…70 °C.');
  });

  it('withholds the calculation table until a physical bore length is measured', () => {
    expect(html).toMatch(/id="bore-physical-length"[^>]*value=""/);
    expect(main).toContain('!physicalLengthValid');
    expect(main).toContain('boreRows.replaceChildren()');
  });

  it('uses the first-open-hole model and requires a measured physical bore length', () => {
    expect(main).toContain('firstOpenHolePositions');
    expect(main).toContain('physicalBoreLengthM');
    expect(main).toContain("byId<HTMLInputElement>('bore-physical-length')");
    expect(main).not.toContain('holePositions(');
    expect(main).toContain('Введіть фізичну довжину каналу');
  });

  it('shows ideal and Benade-corrected coordinates separately', () => {
    expect(html).toContain('Ідеал без поправок, мм');
    expect(html).toContain('Benade, мм');
    expect(html).toContain('Ідеал без поправок (L_eff = L_phys)');
    expect(main).toContain('idealFromOpenEndMm');
    expect(main).toContain('fromOpenEndMm');
  });

  it('keeps numbers tabular so a column of millimetres lines up', () => {
    expect(css).toContain('.bore-table');
    expect(css).toMatch(/font-variant-numeric:\s*tabular-nums/);
  });
});

describe('Length consistency in the panel', () => {
  it('declares the verdict line next to the summary', () => {
    expect(html).toContain('id="bore-consistency"');
    expect(main).toContain("'bore-consistency'");
  });

  it('shows the verdict before the table, because a wrong table is worse than none', () => {
    const fn = main.slice(main.indexOf('function renderBoreCalculator'));
    const verdictAt = fn.indexOf('checkLengthConsistency');
    const tableAt = fn.indexOf('firstOpenHolePositions');
    expect(verdictAt).toBeGreaterThan(-1);
    expect(verdictAt).toBeLessThan(tableAt);
  });

  it('carries the verdict as data, so the style can differ per case', () => {
    expect(main).toContain('dataset.verdict');
    expect(css).toContain("data-verdict='impossible'");
  });
});
