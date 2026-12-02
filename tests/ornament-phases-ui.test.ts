import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('..', import.meta.url));
const html = readFileSync(`${root}/index.html`, 'utf8');
const main = readFileSync(`${root}/src/main.ts`, 'utf8');

describe('Ornament phase review UI', () => {
  it('keeps the DTW reference comparison alongside CPN/STA and phase analysis', () => {
    expect(html).toContain('id="ornament-save-reference"');
    expect(html).toContain('id="ornament-compare"');
    expect(html).toContain('id="ornament-compare-rms"');
    expect(main).toContain('function renderOrnamentComparison');
    expect(main).toContain('comparePitchContoursDtw(referenceTrace, points)');
    expect(main).toContain('renderOrnamentComparison(points)');
  });

  it('exposes the shared CPN/STA contour plot and its measured components', () => {
    expect(html).toContain('id="pitch-contour-chart"');
    expect(html).toContain('id="pitch-contour-status"');
    expect(html).toContain('id="pitch-contour-components"');
    expect(main).toContain("import { analyzePitchContourComponents } from './core/pitch-contour-components'");
    expect(main).toContain('function renderPitchContourComponents');
    expect(main).toContain('analysis.constantPitchNotes');
    expect(main).toContain('analysis.stationaryPoints');
    expect(main).toContain('analysis.gaps');
  });

  it('exposes pauses, peak local glide speed and phase count', () => {
    for (const id of ['ornament-pauses', 'ornament-peak-glide', 'ornament-phase-count']) {
      expect(html, id).toContain(`id="${id}"`);
      expect(main, id).toContain(`'${id}'`);
    }
    expect(main).toContain('analysis.pauseCount');
    expect(main).toContain('analysis.totalPauseDurationMs');
    expect(main).toContain('analysis.peakLocalGlideRateCentsPerSecond');
  });

  it('renders the phases already detected by the ornament analysis core', () => {
    expect(html).toContain('id="ornament-phase-details"');
    expect(html).toContain('id="ornament-phases"');
    expect(main).toContain('function renderOrnamentPhases');
    expect(main).toContain('analysis.phases');
    expect(main).toContain("phase.kind === 'gap'");
    expect(main).toContain("phase.kind === 'hold'");
    expect(main).toContain("phase.direction === 'ascending'");
    expect(main).toContain("phase.direction === 'descending'");
  });

  it('preserves the measured phase order and exact time boundaries', () => {
    expect(main).toContain('for (const phase of analysis.phases)');
    expect(main).toContain('phase.startTimeMs.toFixed(0)');
    expect(main).toContain('phase.endTimeMs.toFixed(0)');
    expect(main).toContain('fragment.append(item)');
  });

  it('uses one shared absolute gap ceiling for CPN/STA and phase analysis', () => {
    expect(main).toContain('DEFAULT_MAX_INTERPOLATION_GAP_MS');
    expect(main).toContain('maxInterpolationGapMs: DEFAULT_MAX_INTERPOLATION_GAP_MS');
    expect(main).toContain('maxGapMs: DEFAULT_MAX_INTERPOLATION_GAP_MS');
    expect(main).toContain('analysis.phases.filter((phase) => phase.kind === \'gap\')');
    expect(main).toContain('gapTransitions.has(`${previous.timeMs}:${point.timeMs}`)');
    expect(main).not.toContain('typicalPitchSampleIntervalMs');
  });

  it('does not estimate a pitch path or rate across a gap', () => {
    expect(main).toContain('Траєкторія невідома; інтервал і швидкість не обчислюються.');
    expect(main).toContain('phase.intervalCents === null');
    expect(main).toContain('phase.meanRateCentsPerSecond === null');
  });

  it('describes modulation as a measured candidate, not a gesture or reed diagnosis', () => {
    expect(main).toContain('кандидат періодичної модуляції');
    expect(main).toContain('не визначає назву прикраси');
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
