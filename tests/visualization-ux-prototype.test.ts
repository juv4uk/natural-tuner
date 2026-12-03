import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const html = readFileSync(
  resolve(process.cwd(), 'experiments/visualization-ux/index.html'),
  'utf8',
);

describe('ізольований UX-прототип режимів візуалізації', () => {
  it('розділяє три сімейства незалежних питань', () => {
    expect(html).toContain('data-family="height"');
    expect(html).toContain('data-family="wave"');
    expect(html).toContain('data-family="analysis"');
    expect(html).toContain('Сімейства візуалізації');
    expect(html).toContain('data-family="height"');
    expect(html).toContain('data-family="wave"');
    expect(html).toContain('data-family="analysis"');
  });

  it('передбачає історію, три режими хвилі та додатковий аналіз', () => {
    for (const id of [
      "id: 'pitch-history'",
      "id: 'hold'",
      "id: 'vibrato'",
      "id: 'wave-polar'",
      "id: 'wave-locked'",
      "id: 'phase-portrait'",
      "id: 'harmonic-ring'",
    ]) {
      expect(html).toContain(id);
    }
  });

  it('оголошує активний режим і керує легендою', () => {
    expect(html).toContain('id="mode-announcement"');
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain('id="show-legend"');
    expect(html).toContain("legend.hidden = !document.getElementById('show-legend').checked");
    expect(html).toContain('id="legend-list"');
  });

  it('має клавіатурне перемикання сімейств і режимів', () => {
    expect(html).toContain("['ArrowLeft', 'ArrowRight', 'Home', 'End']");
    expect(html).toContain('aria-pressed');
    expect(html).toContain('aria-label="Сімейства візуалізації"');
    expect(html).toContain('aria-label="Режими активного сімейства"');
    expect(html).not.toContain('role="tablist"');
  });

  it('показує контекстні налаштування та підтверджує їхню локальну дію', () => {
    for (const id of [
      'window-scale',
      'palette',
      'show-legend',
      'animate-preview',
      'trace-style',
      'tolerance',
      'vibrato-min',
      'samples',
      'trigger',
      'lag',
      'bins',
      'settings-feedback',
    ]) {
      expect(html).toContain('id="' + id + '"');
    }
    expect(html).toContain("modeSettings.addEventListener('change'");
    expect(html).toContain('Це локальне значення UX-макета');
  });

  it('підлаштовує компонування до телефона та поважає reduced motion', () => {
    expect(html).toContain('@media (max-width: 820px)');
    expect(html).toContain('@media (max-width: 560px)');
    expect(html).toContain('@media (prefers-reduced-motion: reduce)');
    expect(html).toContain('matchMedia(\'(prefers-reduced-motion: reduce)\')');
  });

  it('на вузькому екрані використовує синхронізований нативний список режимів', () => {
    expect(html).toContain('id="mobile-mode-select"');
    expect(html).toContain('for="mobile-mode-select"');
    expect(html).toContain('.mode-select-wrap { display: none;');
    expect(html).toContain('.mode-list { display: none; }');
    expect(html).toContain('.mode-select-wrap { display: block; }');
    expect(html).toContain("mobileModeSelect.addEventListener('change'");
    expect(html).toContain('mobileModeSelect.value = activeMode;');
  });

  it('згортає другорядні налаштування за замовчуванням на вузькому екрані', () => {
    expect(html).toContain('id="settings-disclosure"');
    expect(html).toContain('<summary>');
    expect(html).toContain('role="heading" aria-level="2"');
    expect(html).toContain("window.matchMedia('(max-width: 560px)').matches");
    expect(html).toContain('settingsDisclosure.open = false;');
    expect(html).toContain('summary:focus-visible');
  });

  it('не відкриває мікрофон і не створює власний аудіоаналізатор', () => {
    expect(html).not.toContain('getUserMedia');
    expect(html).not.toContain('AudioContext');
    expect(html).not.toContain('AnalyserNode');
    expect(html).not.toContain('requestAnimationFrame');
    expect(html).toContain('мікрофон не активний');
  });


  it('gives the 320px readout enough room for the frequency unit and cents value', () => {
    expect(html).toContain('@media (max-width: 430px)');
    expect(html).toContain('.readout-values > div:nth-child(2) { grid-column: 2; grid-row: 1; }');
    expect(html).toContain('.readout-values > div:nth-child(3) { grid-column: 1 / -1; }');
  });

  it('keeps a clearly labelled illustrative note, F0 and cents readout outside the mode renderer', () => {
    expect(html).toContain('id="shared-readout"');
    expect(html).toContain('id="readout-note"');
    expect(html).toContain('id="readout-frequency"');
    expect(html).toContain('id="readout-cents"');
    expect(html).toContain('Демо · статичні дані');
    expect(html).toContain('це не live-вимір і не активний профіль строю');
    expect(html).not.toContain("sharedReadout.hidden");
  });

  it('описує візуальний знак як макет, а не як реальне вимірювання', () => {
    expect(html).toContain('Макет · синтетичний перегляд');
    expect(html.toLowerCase()).toContain('умовний знак');
    expect(html).toContain('role="img"');
    expect(html).toContain('glyph-desc');
    expect(html).toContain("svgTitle.id = 'glyph-title'");
    expect(html).toContain("svgDesc.id = 'glyph-desc'");
  });
});
