import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Script } from 'node:vm';
import { describe, expect, it } from 'vitest';

const prototypePath = fileURLToPath(
  new URL('../experiments/visualization-mode-ux/index.html', import.meta.url),
);
const html = readFileSync(prototypePath, 'utf8');
const scriptSource = html.match(/<script>([\s\S]*?)<\/script>/)?.[1] ?? '';

describe('Visualization mode UX prototype', () => {
  it('exposes four distinct modes without conflating pitch history and waveform', () => {
    for (const mode of ['history', 'wave', 'hold', 'spectrum']) {
      expect(html).toContain('data-mode="' + mode + '"');
    }
    expect(html).toContain('Кругова історія висоти');
    expect(html).toContain('Кругова осцилограма');
    expect(html).toContain('Phase portrait');
    expect(html).toContain('Гармоніки');
  });

  it('keeps the required synthetic scenarios available to the visual selector', () => {
    for (const scenario of [
      'steady', 'plus5', 'drift', 'vibrato-shallow', 'vibrato-wide',
      'gliss', 'octave', 'attack', 'pause', 'harmonics', 'noise',
    ]) {
      expect(html).toContain('value="' + scenario + '"');
    }
    expect(html).toContain('4,5 Hz');
    expect(html).toContain('6 Hz');
    expect(html).toContain('±12 cents');
    expect(html).toContain('±25 cents');
  });

  it('separates a multi-cycle polar time window from a tracked-F0 one-period crop', () => {
    expect(html).toContain('id="wave-window"');
    expect(html).toContain('20 ms · часове вікно');
    expect(html).toContain('Один період · tracked F0');
    expect(scriptSource).toContain('1 / trackedF0Hz');
    expect(scriptSource).toContain('state.waveWindow');
    expect(scriptSource).toContain('фігура може обертатися');
    expect(scriptSource).toContain('360° = один цикл, phase-locked до tracked F0');
    expect(scriptSource).toContain('Жоден режим B сам по собі не вимірює cents-відхилення від цілі');
  });

  it('uses accessible tabs with keyboard navigation and mode-specific panel', () => {
    expect(html).toContain('role="tablist"');
    expect(html).toContain('role="tab"');
    expect(html).toContain('role="tabpanel"');
    expect(html).toContain('aria-selected="true"');
    expect(scriptSource).toContain('ArrowRight');
    expect(scriptSource).toContain('ArrowLeft');
    expect(scriptSource).toContain('Home');
    expect(scriptSource).toContain('End');
  });

  it('does not bridge a long tracking dropout or an octave jump in the radial history', () => {
    expect(scriptSource).toContain('gapMs > 180');
    expect(scriptSource).toContain('sample.octave !== previous.octave');
    expect(scriptSource).toContain('Simulate a loss of tracking in the middle of the history window');
  });

  it('provides non-colour cues, per-mode legends, and reduced-motion support', () => {
    expect(html).toContain('штрихова');
    expect(html).toContain('крапкова');
    expect(scriptSource).toContain('function renderLegend');
    expect(html).toContain('prefers-reduced-motion: reduce');
    expect(html).toContain('data-reduced-motion="true"');
  });

  it('has a responsive small-screen layout and does not request microphone access', () => {
    expect(html).toContain('max-width: 640px');
    expect(html).toContain('max-width: 360px');
    expect(html).not.toContain('getUserMedia');
    expect(html).not.toContain('new AudioContext');
  });

  it('contains syntactically valid standalone JavaScript', () => {
    expect(scriptSource.length).toBeGreaterThan(1000);
    expect(() => new Script(scriptSource, { filename: 'visualization-mode-ux.js' })).not.toThrow();
  });
});
