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
      'ornament-pauses',
      'ornament-peak-glide',
      'ornament-phase-count',
      'ornament-phase-details',
      'ornament-phases',
      'ornament-plot',
      'ornament-chart-caption',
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

  it('shows intermediate holds and peak local glide speed from the research core', () => {
    expect(main).toContain('analysis.pauseCount');
    expect(main).toContain('analysis.totalPauseDurationMs');
    expect(main).toContain('analysis.peakLocalGlideRateCentsPerSecond');
    expect(main).toContain('analysis.phases');
  });

  it('plots sampled pitch points without drawing across long gaps', () => {
    expect(main).toContain('function renderOrnamentPlot');
    expect(main).toContain('point.timeMs - previous.timeMs > 100');
    expect(main).toContain("make('polyline'");
    expect(main).toContain("make('rect'");
    expect(html).toContain('Розриви — це невиміряний час');
  });

  it('reports periodic modulation without assigning a gesture or diagnosing the reed', () => {
    expect(main).toContain('кандидат періодичної модуляції');
    expect(main).toContain('не визначає назву прикраси');
    expect(main).not.toContain('нестабільну тростину');
    expect(main).not.toContain('поза смугою жестів');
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
