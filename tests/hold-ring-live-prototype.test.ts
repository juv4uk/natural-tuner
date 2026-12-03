import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const prototypeHtml = readFileSync(
  new URL('../experiments/hold-ring-live/index.html', import.meta.url),
  'utf8',
);

describe('live hold-ring integration prototype', () => {
  it('imports the existing YIN detector instead of implementing a second detector', () => {
    expect(prototypeHtml).toContain("import { detectPitchYin } from '../../src/audio/yin.ts'");
    expect(prototypeHtml).not.toMatch(/function\s+detectPitchYin\s*\(/u);
  });

  it('uses app note formatting but does not octave-fold the hold-ring input', () => {
    expect(prototypeHtml).toContain("import { nearestEqualTemperedPitch } from '../../src/core/notes.ts'");
    expect(prototypeHtml).not.toContain('correctOctaveError');
    expect(prototypeHtml).toContain("import { holdRingArcPath, holdRingGeometry } from '../../src/core/visual-modes.ts'");
  });

  it('uses monotonic timestamps and reports silence when fresh estimates stop', () => {
    expect(prototypeHtml).toContain('atMs: nowMs');
    expect(prototypeHtml).toContain('performance.now()');
    expect(prototypeHtml).toContain('gapMs: 250');
    expect(prototypeHtml).toContain("'silent'");
  });

  it('draws the hold arc before the note markers and keeps the note readout', () => {
    expect(prototypeHtml.indexOf('id="hold-arc"')).toBeLessThan(prototypeHtml.indexOf('id="note-markers"'));
    expect(prototypeHtml).toContain('id="note-value"');
    expect(prototypeHtml).toContain('id="frequency-value"');
    expect(prototypeHtml).toContain('id="cents-value"');
    expect(prototypeHtml).toContain('12-TET · A4 = 440 Гц (демо)');
  });

  it('has a compact center, narrow mobile layout and reduced-motion support', () => {
    expect(prototypeHtml).toContain('width: 40%');
    expect(prototypeHtml).toContain('@media (max-width: 360px)');
    expect(prototypeHtml).toContain('prefers-reduced-motion');
    expect(prototypeHtml).toContain("streakRing.setAttribute('r', geometry.streak.radius.toFixed(2))");
    expect(prototypeHtml).toContain("if (state.verdict === 'silent')");
  });
});
