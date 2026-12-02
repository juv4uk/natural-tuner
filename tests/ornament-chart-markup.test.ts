import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const chart = html.match(/<svg id="ornament-chart"[\\s\\S]*?<\\/svg>/)?.[0] ?? '';

describe('Ornament chart markup', () => {
  it('keeps CPN bands beneath the measured trace and STA markers above it in one SVG', () => {
    const layers = [...chart.matchAll(/<g id="(ornament-chart-[^"]+)"/g)]
      .map((match) => match[1]);
    expect(layers).toEqual([
      'ornament-chart-grid',
      'ornament-chart-cpn',
      'ornament-chart-traces',
      'ornament-chart-sta',
    ]);
    expect((html.match(/id="ornament-chart"/g) ?? [])).toHaveLength(1);
  });

  it('labels the percentile band and turning-point markers', () => {
    expect(html).toContain('ornament-legend-cpn">стала нота P05–P95');
    expect(html).toContain('ornament-legend-sta">точка повороту');
    expect(html).toContain("Пропуск не з'єднується лінією");
  });
});
