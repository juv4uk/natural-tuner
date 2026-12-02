import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('..', import.meta.url));
const html = readFileSync(`${root}/index.html`, 'utf8');

describe('Ornament Lab detail-panel structure', () => {
  it('exposes pause count, duration, peak glide and phase count', () => {
    for (const id of [
      'ornament-pauses',
      'ornament-pause-duration',
      'ornament-peak-glide',
      'ornament-phase-count',
    ]) {
      expect(html.indexOf(`id="${id}"`)).toBeGreaterThan(-1);
    }
  });

  it('keeps the phase list and CPN/STA explanation in expandable details', () => {
    expect(html).toMatch(/<details id="ornament-phase-details"[^>]*hidden>/);
    expect(html).toMatch(/<ol id="ornament-phases" class="ornament-phases"><\/ol>/);
    expect(html).toMatch(/<details id="pitch-contour-results"[^>]*hidden>/);
    expect(html.indexOf('id="pitch-contour-status"')).toBeGreaterThan(-1);
    expect(html.indexOf('id="pitch-contour-components"')).toBeGreaterThan(-1);
  });

  it('keeps the graph layers ordered from grid, to CPN, trace, then STA', () => {
    const grid = html.indexOf('id="ornament-chart-grid"');
    const cpn = html.indexOf('id="ornament-chart-cpn"');
    const trace = html.indexOf('id="ornament-chart-traces"');
    const sta = html.indexOf('id="ornament-chart-sta"');
    expect(grid).toBeGreaterThan(-1);
    expect(cpn).toBeGreaterThan(grid);
    expect(trace).toBeGreaterThan(cpn);
    expect(sta).toBeGreaterThan(trace);
  });
});
