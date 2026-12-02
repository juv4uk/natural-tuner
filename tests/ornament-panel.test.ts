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
      'ornament-audio-export',
      'ornament-audio-status',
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

  it('offers a separate WAV export for audio captured with the pitch trace', () => {
    expect(main).toContain('new PcmAudioRecorder(context, source, {');
    expect(main).toContain('await audioRecorder?.stop()');
    expect(main).toContain('firstSampleOffsetMs');
    expect(main).toContain('ornamentRecordingStamp');
    expect(main).toContain('workletModuleUrl');
    expect(main).toContain('await audioRecorder.start()');
    expect(main).toContain('ornamentStartPromise');
    expect(main).toContain('ornamentStopPromise');
    expect(main).toContain('AudioWorklet · окремий аудіопотік');
    expect(main).toContain('exportOrnamentAudio');
    expect(main).toContain('ornamentAudioExportButton.disabled = ornamentAudioBlob === null');
    expect(html).toContain('Експорт аудіо WAV');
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

describe('Ornament reference comparison', () => {
  it('declares the comparison elements', () => {
    for (const id of [
      'ornament-save-reference',
      'ornament-compare',
      'ornament-compare-mean',
      'ornament-compare-rms',
      'ornament-compare-max',
      'ornament-compare-duration',
      'ornament-compare-offset',
      'ornament-compare-note',
    ]) {
      expect(html, id).toContain(`id="${id}"`);
      expect(main, id).toContain(`'${id}'`);
    }
  });

  it('wires the DTW module that existed but was never connected', () => {
    expect(main).toContain('comparePitchContoursDtw');
    expect(main).toContain('referenceTrace');
  });

  it('keeps the reference in the session, not on disk', () => {
    expect(main).toContain('referenceTrace = points.map');
    expect(main).not.toMatch(/localStorage\.setItem\([^)]*reference/i);
  });

  it('reports deviation in cents, where the same number means the same interval', () => {
    expect(main).toContain('meanAbsoluteDeviationCents');
    expect(main).toContain('durationRatio');
    expect(main).toContain('startOffsetCents');
  });

  it('separates a tempo difference from a shape difference', () => {
    expect(main).toContain('sameTimeMeanAbsoluteDeviationCents');
    expect(main).toContain('переважно темпом');
    expect(main).toContain('різниця у формі контуру');
  });

  it('says why a comparison is impossible instead of throwing', () => {
    expect(main).toContain('Порівняння неможливе');
  });
});


describe('Ornament trace chart', () => {
  it('declares the chart elements and a title for screen readers', () => {
    for (const id of ['ornament-chart-wrap', 'ornament-chart-grid', 'ornament-chart-traces']) {
      expect(html, id).toContain(`id="${id}"`);
      expect(main, id).toContain(`'${id}'`);
    }
    // The <svg> itself is only a container: the renderer draws into the two groups.
    expect(html).toContain('id="ornament-chart"');
    expect(html).toContain('ornament-chart-title');
    expect(html).toContain('role="img"');
  });

  it('draws the trace the analyser produced, not a second reading of the pitch', () => {
    expect(main).toContain('buildTraceChart');
    expect(main).toMatch(/renderOrnamentChart\(points, analysis\)/);
  });

  it('marks a gap as a gap rather than a measured movement', () => {
    expect(main).toContain('is-${segment.kind}');
    expect(html).toContain("Пропуск не з'єднується лінією");
  });

  it('hides the chart when there is nothing to draw', () => {
    expect(main).toMatch(/ornamentChartWrap\.hidden = true/);
    expect(main).toMatch(/ornamentChartWrap\.hidden = false/);
  });
});

describe('Ornament phase table', () => {
  it('declares the table elements', () => {
    for (const id of ['ornament-phases', 'ornament-phase-rows']) {
      expect(html, id).toContain(`id="${id}"`);
      expect(main, id).toContain(`'${id}'`);
    }
  });

  it('uses the formatter instead of building strings in the renderer', () => {
    expect(main).toContain('describePhases');
    expect(main).toMatch(/renderOrnamentPhases\(analysis\)/);
  });

  it('says why a gap has no numbers', () => {
    expect(html).toContain('У пропуску немає ні інтервалу, ні швидкості');
  });

  it('marks the gap row so it is not read as movement', () => {
    expect(main).toContain('dataset.kind');
    expect(html).toContain('ornament-phase-rows');
  });
});

describe('Ornament phrase summary', () => {
  it('declares the phrase elements', () => {
    for (const id of ['ornament-phrase', 'ornament-phrase-sentence', 'ornament-note-rows', 'ornament-turning-rows']) {
      expect(html, id).toContain(`id="${id}"`);
      expect(main, id).toContain(`'${id}'`);
    }
  });

  it('wires the contour components module that was never connected', () => {
    expect(main).toContain('analyzePitchContourComponents');
    expect(main).toContain('summarizePhrase');
  });

  it('shows spread next to duration, because holding still is a different skill', () => {
    expect(html).toContain('Розкид');
    expect(html).toContain('5–95 процентилів');
  });

  it('hides the phrase block when there is no phrase', () => {
    expect(main).toMatch(/ornamentPhrase\.hidden = true/);
    expect(main).toMatch(/ornamentPhrase\.hidden = false/);
  });
});


describe('Ornament CPN/STA overlays', () => {
  it('declares one chart with CPN bands and STA marker layers', () => {
    for (const id of ['ornament-chart-cpn', 'ornament-chart-traces', 'ornament-chart-sta']) {
      expect(html).toContain(`id="${id}"`);
      expect(main).toContain(`'${id}'`);
    }
    expect(html).toContain('ornament-legend-cpn');
    expect(html).toContain('ornament-legend-sta');
    expect(html).not.toContain('id="pitch-contour-chart"');
  });

  it('uses the exact quantile offsets for bands and markers on the existing cents/time axes', () => {
    expect(main).toContain('chart.constantPitchBands.map');
    expect(main).toContain('chart.stationaryMarkers.map');
    expect(main).toContain('ornament-chart-cpn-band');
    expect(main).toContain('ornament-chart-sta-marker');
    expect(main).toContain('renderOrnamentChart(points, analysis, contour)');
  });

  it('reuses one contour analysis for the phrase summary and chart overlays', () => {
    const start = main.indexOf('function renderOrnamentAnalysis(');
    const end = main.indexOf('function renderOrnamentComparison(', start);
    const analysis = main.slice(start, end);
    expect(analysis).toContain('const contour = analyzePitchContourComponents(points)');
    expect(analysis).toContain('renderOrnamentChart(points, analysis, contour)');
    expect(analysis).toContain('renderOrnamentPhrase(points, contour)');
  });
});
