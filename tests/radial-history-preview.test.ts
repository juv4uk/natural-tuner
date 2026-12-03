import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const html = readFileSync(
  resolve(process.cwd(), 'experiments/radial-pitch-history-preview/index.html'),
  'utf8',
);
const smoke = readFileSync(
  resolve(process.cwd(), 'scripts/radial-history-preview-smoke.mjs'),
  'utf8',
);
const core = readFileSync(
  resolve(process.cwd(), 'src/core/radial-pitch-history.ts'),
  'utf8',
);

describe('ізольований preview радіальної історії висоти', () => {
  it('використовує спільне ядро й чинне перетворення кута циферблата', () => {
    expect(html).toContain("import { RadialPitchHistory } from '/src/core/radial-pitch-history.ts'");
    expect(html).toContain("import { frequencyToDialAngle } from '/src/core/dial.ts'");
    expect(html).toContain('new RadialPitchHistory(');
  });

  it('зберігає геометричний safe-zone контракт 76 → 131 навколо 40% readout', () => {
    expect(html).toContain('innerRadius: 76');
    expect(html).toContain('outerRadius: 131');
    expect(html).toContain('width: 40%;');
    expect(html).toContain('height: 40%;');
    expect(html).toContain('class="dial-center" id="dial-center"');
    expect(core).toContain('newest at the outside');
  });

  it('перевіряє паузу, octave jump, stale і дев’ять синтетичних сценаріїв', () => {
    for (const id of ['stable', 'plus5', 'drift', 'vibrato', 'glissando', 'octave', 'dropout', 'silent', 'noise']) {
      expect(html).toContain(id + ':');
      expect(smoke).toContain("value: '" + id + "'");
    }
    expect(html).toContain("case 'dropout'");
    expect(html).toContain("case 'silent'");
    expect(html).toContain('geometry.breakCount');
    expect(html).toContain("status.dataset.state = 'stale'");
  });

  it('не запускає другий audio path або pitch detector у лабораторії геометрії', () => {
    expect(html).not.toContain('getUserMedia');
    expect(html).not.toContain('AudioContext');
    expect(html).not.toContain('AnalyserNode');
    expect(html).not.toContain('detectPitchYin');
    expect(html).toContain('Синтетичний макет');
  });

  it('має доступні назву, опис, легенду та повідомлення стану', () => {
    expect(html).toContain('aria-labelledby="dial-title dial-desc"');
    expect(html).toContain('id="trace-status" role="status" aria-live="polite"');
    expect(html).toContain('aria-label="Легенда точності"');
    expect(html).toContain('@media (prefers-reduced-motion: reduce)');
  });

  it('browser acceptance перевіряє reflow, центральне перекриття й межі trace radius', () => {
    for (const width of ['320', '360', '390', '430', '768', '1280']) {
      expect(smoke).toContain("name: '" + width + "'");
    }
    expect(smoke).toContain('horizontalOverflow');
    expect(smoke).toContain('centerFits');
    expect(smoke).toContain('centerWidthRatio');
    expect(smoke).toContain('minimumRadius >= 75.99');
    expect(smoke).toContain('maximumRadius <= 131.01');
    expect(smoke).toContain('labelCssPixels >= 12');
  });
});
