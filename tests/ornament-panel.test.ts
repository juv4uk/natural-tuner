import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('..', import.meta.url));
const html = readFileSync(`${root}/index.html`, 'utf8');
const main = readFileSync(`${root}/src/main.ts`, 'utf8');

describe('Ornament panel', () => {
  it('declares every element the renderer reads', () => {
    for (const id of [
      'ornament-record',
      'ornament-export',
      'ornament-status',
      'ornament-results',
      'ornament-duration',
      'ornament-samples',
      'ornament-interval',
      'ornament-glide',
      'ornament-monotonicity',
      'ornament-turns',
      'ornament-modulation',
      'ornament-gaps',
      'ornament-note',
    ]) {
      expect(html, id).toContain(`id="${id}"`);
      expect(main, id).toContain(`'${id}'`);
    }
  });

  it('wires the analyser that existed but was never connected', () => {
    expect(main).toContain('analyzeOrnamentTrace');
    expect(main).toContain('new PitchTraceRecorder');
    expect(main).toMatch(/traceRecorder\.start\(\)/);
    expect(main).toMatch(/traceRecorder\.stop\(\)/);
  });

  it('feeds the recorder from the same estimate the dial shows', () => {
    // A second, differently filtered pitch would describe something the user
    // never saw. The trace must come from `smoothed`.
    const tick = main.slice(main.indexOf("if (traceRecorder.state === 'recording')"));
    expect(tick.slice(0, 120)).toContain('smoothed');
  });

  it('does not name a gesture, because a single number cannot', () => {
    expect(html).toContain('Жест не називається автоматично');
    expect(main).toContain('Назву жесту визначає контекст');
  });

  it('reads the modulation band the sources give, and says what lies outside it', () => {
    expect(main).toContain('3–7,5 Гц');
    expect(main).toContain('5–8 Гц');
    expect(main).toContain('поза смугою жестів');
  });

  it('exports the trace as CSV rather than only showing it', () => {
    expect(main).toContain('serializePitchTraceCsv');
    expect(html).toContain('Експорт CSV');
  });

  it('refuses to analyse a trace that is too short', () => {
    expect(main).toMatch(/points\.length < 3/);
    expect(main).toContain('замало для аналізу');
  });
});
