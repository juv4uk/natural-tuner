import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('..', import.meta.url));
const html = readFileSync(`${root}/index.html`, 'utf8');
const main = readFileSync(`${root}/src/main.ts`, 'utf8');
const chart = readFileSync(`${root}/src/core/trace-chart.ts`, 'utf8');
const ornament = readFileSync(`${root}/src/core/ornament.ts`, 'utf8');

describe('Integrated Ornament Lab overlays', () => {
  it('keeps the DTW reference comparison alongside the contour analysis', () => {
    expect(html).toContain('id="ornament-save-reference"');
    expect(html).toContain('id="ornament-compare"');
    expect(html).toContain('id="ornament-compare-rms"');
    expect(main).toContain('function renderOrnamentComparison');
    expect(main).toContain('comparePitchContoursDtw(referenceTrace, points)');
    expect(main).toContain('renderOrnamentComparison(points)');
  });

  it('uses one SVG with CPN and STA overlay layers, not a duplicate chart', () => {
    expect(html).toContain('id="ornament-chart"');
    expect(html).toContain('id="ornament-chart-cpn"');
    expect(html).toContain('id="ornament-chart-traces"');
    expect(html).toContain('id="ornament-chart-sta"');
    expect(html).not.toContain('id="pitch-contour-chart"');
    expect(main).toContain('function renderOrnamentChart');
    expect(main).toContain('ornamentChartCpn.replaceChildren');
    expect(main).toContain('ornamentChartSta.replaceChildren');
    expect(main).toContain('buildTraceChart(points, analysis.phases, 720, 220, contour');
  });

  it('projects CPN bands and STA markers using the same cents/time scale', () => {
    expect(chart).toContain('constantPitchBands');
    expect(chart).toContain('stationaryMarkers');
    expect(chart).toContain('centsFrom(firstHz, note.medianFrequencyHz)');
    expect(chart).toContain('centsFrom(firstHz, point.frequencyHz)');
    expect(chart).toContain('toX(note.startTimeMs)');
    expect(chart).toContain('toX(point.timeMs)');
  });

  it('uses one shared absolute 100 ms ceiling in both analyses', () => {
    expect(main).toContain('DEFAULT_MAX_INTERPOLATION_GAP_MS');
    expect(main).toContain('maxInterpolationGapMs: DEFAULT_MAX_INTERPOLATION_GAP_MS');
    expect(main).toContain('maxGapMs: DEFAULT_MAX_INTERPOLATION_GAP_MS');
    expect(ornament).toContain('DEFAULT_MAX_INTERPOLATION_GAP_MS = 100');
  });

  it('shows measured CPN/STA data as annotations and a list, not a second graph', () => {
    expect(html).toContain('id="pitch-contour-results"');
    expect(html).toContain('id="pitch-contour-status"');
    expect(html).toContain('id="pitch-contour-components"');
    expect(main).toContain('function renderPitchContourComponents');
    expect(main).toContain('contour.constantPitchNotes.map');
    expect(main).toContain('contour.stationaryPoints.map');
    expect(main).toContain('maxGapMs: DEFAULT_MAX_INTERPOLATION_GAP_MS');
  });

  it('reports pauses, pause duration and peak local glide rate', () => {
    for (const id of ['ornament-pauses', 'ornament-pause-duration', 'ornament-peak-glide', 'ornament-phase-count']) {
      expect(html).toContain(`id="${id}"`);
    }
    expect(main).toContain('analysis.pauseCount');
    expect(main).toContain('analysis.totalPauseDurationMs');
    expect(main).toContain('analysis.peakLocalGlideRateCentsPerSecond');
  });

  it('preserves the measured phase order and exact time boundaries', () => {
    expect(main).toContain('for (const phase of analysis.phases)');
    expect(main).toContain('phase.startTimeMs.toFixed(0)');
    expect(main).toContain('phase.endTimeMs.toFixed(0)');
    expect(main).toContain('fragment.append(item)');
  });

  it('does not infer interval or speed across a gap', () => {
    expect(main).toContain('Траєкторія невідома; інтервал і швидкість не обчислюються.');
    expect(main).toContain('phase.intervalCents === null');
    expect(main).toContain('phase.meanRateCentsPerSecond === null');
  });

  it('describes modulation as a measured candidate, not a gesture or reed diagnosis', () => {
    expect(main).toContain('Кандидат періодичної модуляції');
    expect(main).toContain('не автоматична назва прикраси');
    expect(main).not.toContain('нестабільну тростину');
    expect(main).not.toContain('поза смугою жестів');
  });

  it('keeps phase output hidden until a usable trace is analysed', () => {
    expect(html).toMatch(/id="ornament-phase-details"[^>]*hidden/);
    expect(main).toContain('ornamentPhaseDetails.hidden = true');
    expect(main).toContain('ornamentPhaseDetails.hidden = analysis.phases.length === 0');
  });

  it('keeps research documentation aligned with the actual UI and its limits', () => {
    const lab = readFileSync(`${root}/docs/INDIAN_ORNAMENT_LAB.md`, 'utf8');
    const contour = readFileSync(`${root}/docs/INDIAN_CONTOUR_COMPONENTS.md`, 'utf8');
    const readme = readFileSync(`${root}/README.md`, 'utf8');
    expect(lab).toContain('не зберігає сирий звук');
    expect(lab).toContain('DEFAULT_MAX_INTERPOLATION_GAP_MS');
    expect(lab).toContain('абсолютний поріг пропуску в UI — 100 мс');
    expect(lab).toContain('DTW');
    expect(lab).not.toContain('поки не має окремої UI-панелі');
    expect(contour).toContain('analysis.gaps');
    expect(contour).toContain('maxGapMs = 100');
    expect(readme).toContain('графік CPN/STA');
  });
});
