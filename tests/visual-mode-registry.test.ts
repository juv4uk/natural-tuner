import { describe, expect, it } from 'vitest';
import {
  VISUAL_MODES,
  findVisualMode,
  modesForFamily,
  readyModes,
} from '../src/core/visual-mode-registry';

/**
 * Реєстр — це дані, і дані можуть розійтися з кодом. Тест імпортує кожен модуль і
 * перевіряє, що названий експорт справді існує. Без цього реєстр виглядав би
 * авторитетно й брехав.
 */
describe('реєстр режимів візуалізації', () => {
  it('кожен запис вказує на реальний експорт у реальному модулі', async () => {
    for (const mode of VISUAL_MODES) {
      const path = `../${mode.module.replace(/^src\//, 'src/')}`;
      const module = await import(/* @vite-ignore */ path);
      const exported = (module as Record<string, unknown>)[mode.entry];
      expect(exported, `${mode.id}: ${mode.module} → ${mode.entry}`).toBeDefined();
      expect(typeof exported, `${mode.id}: ${mode.entry} мусить бути функцією або класом`).toBe(
        'function',
      );
    }
  });

  it('ідентифікатори унікальні — інакше збережені налаштування зіткнуться', () => {
    const ids = VISUAL_MODES.map((mode) => mode.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('кожен режим належить до відомої родини й має вхід', () => {
    for (const mode of VISUAL_MODES) {
      expect(['pitch', 'waveform', 'timbre']).toContain(mode.family);
      expect(['pitch-samples', 'pcm', 'spectrum', 'harmonics']).toContain(mode.input);
      expect(mode.question.length).toBeGreaterThan(10);
    }
  });

  it('родини не порожні: інакше перемикач показував би пусту вкладку', () => {
    for (const family of ['pitch', 'waveform', 'timbre'] as const) {
      expect(modesForFamily(family).length, family).toBeGreaterThan(0);
    }
  });

  it('готові режими не посилаються на прототипи', () => {
    for (const mode of readyModes()) {
      expect(mode.module, mode.id).not.toContain('/prototypes/');
    }
  });

  it('спектрограма отримує готовий Spectrum, а не гармонічний список', () => {
    expect(findVisualMode('spectrogram')?.input).toBe('spectrum');
  });

  it('пошук за id працює і не вигадує неіснуючих', () => {
    expect(findVisualMode('hold-ring')?.family).toBe('pitch');
    expect(findVisualMode('nope')).toBeUndefined();
  });

  it('рівно три родини режимів: висота, форма хвилі, тембр', () => {
    // Це не косметика: родини відповідають на різні питання, і змішувати їх в
    // одному перемикачі означало б пропонувати музиканту порівнювати непорівнюване.
    expect(new Set(VISUAL_MODES.map((mode) => mode.family)).size).toBe(3);
  });
});
