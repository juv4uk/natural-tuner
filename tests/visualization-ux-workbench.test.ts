import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Script } from 'node:vm';
import { describe, expect, it } from 'vitest';

const html = readFileSync(
  resolve(process.cwd(), 'experiments/visualization-ux-workbench/index.html'),
  'utf8',
);
const script = html.match(/<script>([\s\S]*?)<\/script>/u)?.[1] ?? '';

describe('ізольований UX-workbench режимів Natural Tuner', () => {
  it('має п’ять незалежних режимів із різними назвами', () => {
    for (const mode of ['pitch', 'wave', 'hold', 'vibrato', 'spectrum']) {
      expect(html).toContain(`value="${mode}"`);
    }
    expect(html).toContain('Історія висоти');
    expect(html).toContain('Кругова осцилограма');
    expect(html).toContain('Утримання ноти');
    expect(html).toContain('Вібрато');
    expect(html).toContain('Круговий спектр');
  });

  it('покриває всі обов’язкові сімейства тестових сигналів', () => {
    for (const scenario of [
      'stable',
      'plus5',
      'drift',
      'vibrato',
      'slowVibrato',
      'glissando',
      'octave',
      'attack',
      'pause',
      'harmonics',
      'noise',
    ]) {
      expect(script).toContain(`"${scenario}"`);
    }
  });

  it('не змішує pitch estimates, PCM waveform та spectrum', () => {
    expect(html).toContain('Кут — абсолютна висота');
    expect(html).toContain('сирих аудіосемплів');
    expect(html).toContain('кут = номер гармоніки');
    expect(html).toContain('режим B — сирі аудіосемпли');
    expect(html).not.toContain('назива');
    expect(script).not.toMatch(/getUserMedia|AudioContext|AnalyserNode|createMediaStreamSource/u);
  });

  it('фіксує tracked F0 як фазову опору форми хвилі', () => {
    expect(html).toContain('trackedF0Hz');
    expect(html).toContain('targetF0Hz');
    expect(html).toContain('unlocked');
    expect(html).toContain('phase error');
  });

  it('має responsive та доступні контроли', () => {
    expect(html).toContain('min-width: 320px');
    expect(html).toContain('@media (max-width:620px)');
    expect(html).toContain('min-height:48px');
    expect(html).toContain('role="radiogroup"');
    expect(html).toContain('focus-visible');
    expect(html).toContain('prefers-reduced-motion: reduce');
    expect(html).toContain('high-contrast');
    expect(html).toContain('no-motion');
  });

  it('не активує мікрофон і оголошує обмеження синтетичного макета', () => {
    expect(html).toContain('мікрофон вимкнено');
    expect(html).toContain('синтетичними даними');
    expect(html).toContain('Доступу до мікрофона немає');
    expect(script).not.toMatch(/navigator\.mediaDevices|AudioWorklet|MediaStream/u);
  });

  it('має коректний синтаксис JavaScript', () => {
    expect(script.length).toBeGreaterThan(5_000);
    expect(() => new Script(script)).not.toThrow();
  });
});
