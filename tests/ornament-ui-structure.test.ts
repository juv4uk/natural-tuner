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

  it('keeps the shared CPN/STA graph independent from the expandable explanation panels', () => {
    const svg = html.indexOf('id="ornament-chart"');
    const details = html.indexOf('id="ornament-phase-details"');
    const components = html.indexOf('id="pitch-contour-results"');
    expect(svg).toBeGreaterThan(-1);
    expect(details).toBeGreaterThan(svg);
    expect(components).toBeGreaterThan(details);
  });
});
