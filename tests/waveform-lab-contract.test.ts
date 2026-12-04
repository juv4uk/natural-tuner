import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Сторінка «Форми звуку» — артефакт, який легко зламати тихо: досить
 * переплутати id або не підключити модуль, і всі юніт-тести лишаться зеленими,
 * а екран буде порожній.
 */
const html = readFileSync(resolve(process.cwd(), 'waveform-lab.html'), 'utf8');
const smoke = readFileSync(resolve(process.cwd(), 'scripts/waveform-lab-smoke.mjs'), 'utf8');
const page = readFileSync(resolve(process.cwd(), 'src/waveform-lab.ts'), 'utf8');

describe('waveform lab', () => {
  it('показує всі три подання', () => {
    for (const id of ['trace-canvas', 'circle-canvas', 'spectrogram-canvas']) {
      expect(html, id).toContain(id);
    }
  });

  it('має керування мікрофоном', () => {
    expect(html).toContain('id="waveform-start"');
    expect(html).toContain('id="waveform-stop"');
    expect(html).toContain('aria-live');
  });

  it('попереджає, що форма не є висотою', () => {
    // Головна пастка читання осцилограми.
    expect(html).toContain('тембр');
    expect(html).toContain('не означає фальшивої ноти');
  });

  it('бере наявні ядра, а не дублює їх', () => {
    // Спектрограма вже є в src/core/spectrogram.ts; другий реалізації не треба.
    expect(page).toContain("from './core/spectrogram'");
    expect(page).toContain("from './prototypes/circular-waveform'");
    expect(page).toContain("from './audio/spectrum'");
  });

  it('перевіряється на живому сигналі, а не лише читається', () => {
    expect(smoke).toContain('--use-file-for-fake-audio-capture');
    expect(smoke).toContain('spectrogram-canvas');
    expect(smoke).toContain('process.exit(1)');
  });

  it('входить у збірку як окрема сторінка', () => {
    const config = readFileSync(resolve(process.cwd(), 'vite.config.ts'), 'utf8');
    expect(config).toContain('waveform-lab.html');
  });
});
