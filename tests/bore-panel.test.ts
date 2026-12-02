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
    // 177.5 Hz, 25.2 mm bore, 10 mm hole, 3.4 mm wall: the prototype's figures,
    // so the panel opens on something true rather than on placeholders.
    expect(html).toMatch(/id="bore-fundamental"[^>]*value="177\.5"/);
    expect(html).toMatch(/id="bore-diameter"[^>]*value="25\.2"/);
    expect(html).toMatch(/id="bore-hole-diameter"[^>]*value="10"/);
    expect(html).toMatch(/id="bore-wall"[^>]*value="3\.4"/);
  });

  it('recomputes on every input change, not only on load', () => {
    expect(main).toContain('renderBoreCalculator');
    expect(main).toMatch(/addEventListener\('input', renderBoreCalculator\)/);
    expect(main).toMatch(/renderBoreCalculator\(\);/);
  });

  it('says what it cannot do instead of looking authoritative', () => {
    const section = html.slice(html.indexOf('id="bore-title"'), html.indexOf('instrument-targets-title'));
    expect(section).toContain('не креслення');
    expect(section).toContain('Свердліть один отвір');
  });

  it('warns instead of printing rows when a hole is wider than the bore', () => {
    expect(main).toContain('Отвір не може бути ширшим за канал');
  });

  it('reports reed-end acoustic coordinates without inventing a physical drill mark', () => {
    expect(html).toContain('акустичні координати від reed-end');
    expect(html).toContain('Акуст. від reed-end, мм');
    expect(main).toContain('acousticDistanceFromReedMm');
    expect(main).toContain('не фізичні мітки від bell-end');
    expect(html).toContain('role="status"');
  });

  it('accepts temperatures below zero Celsius', () => {
    expect(html).toMatch(/id="bore-temperature"[^>]*min="-50"[^>]*max="70"/);
    expect(main).toContain('temperatureC >= -50 && temperatureC <= 70');
  });

  it('keeps numbers tabular so a column of millimetres lines up', () => {
    expect(css).toContain('.bore-table');
    expect(css).toMatch(/font-variant-numeric:\s*tabular-nums/);
  });
});
