import { describe, expect, it } from 'vitest';
import { SpectrogramBuffer } from '../src/core/spectrogram';

const binHz = 48000 / 2048;

/** Кадр із піком на заданій частоті. */
function frame(tMs: number, peakHz: number, peak = 1, floor = 1e-4) {
  const bins = 1024;
  const magnitudes = new Array(bins).fill(floor);
  magnitudes[Math.round(peakHz / binHz)] = peak;
  return { tMs, binHz, magnitudes };
}

describe('спектрограма', () => {
  it('не накопичує кадри без обмеження', () => {
    // Без цього вкладка з'їдає пам'ять за кілька хвилин.
    const buffer = new SpectrogramBuffer({ maxFrames: 10 });
    for (let index = 0; index < 50; index += 1) buffer.push(frame(index * 10, 440));
    expect(buffer.length).toBe(10);
  });

  it('ставить рівень 1 там, де пік, і близько 0 — у тиші', () => {
    const buffer = new SpectrogramBuffer();
    buffer.push(frame(0, 440, 1, 1e-5));
    const result = buffer.render({ columns: 8, rows: 16, minHz: 100, maxHz: 1000, rangeDb: 60 });
    const loudest = Math.max(...result.cells.map((cell) => cell.level));
    const quietest = Math.min(...result.cells.map((cell) => cell.level));
    expect(loudest).toBeCloseTo(1, 2);
    expect(quietest).toBeLessThan(0.05);
  });

  it('кладе пік у рядок, що відповідає його частоті', () => {
    // 440 Гц у діапазоні 100…1000 при 16 рядках — це рядок (440−100)/900·16 ≈ 6.
    const buffer = new SpectrogramBuffer();
    buffer.push(frame(0, 440, 1, 1e-6));
    const result = buffer.render({ columns: 2, rows: 16, minHz: 100, maxHz: 1000 });
    const brightest = result.cells.reduce((best, cell) => (cell.level > best.level ? cell : best));
    expect(brightest.row).toBeGreaterThanOrEqual(5);
    expect(brightest.row).toBeLessThanOrEqual(7);
  });

  it('усереднює кадри в стовпець, а не бере кожен N-й', () => {
    // Коротка подія між вибірками не має зникати.
    const buffer = new SpectrogramBuffer();
    buffer.push(frame(0, 200, 1e-6, 1e-6));
    buffer.push(frame(10, 200, 1, 1e-6));
    buffer.push(frame(20, 200, 1e-6, 1e-6));
    const result = buffer.render({ columns: 2, rows: 8, minHz: 100, maxHz: 400 });
    const peak = Math.max(...result.cells.map((cell) => cell.level));
    expect(peak).toBeGreaterThan(0.3);
  });

  it('порожнє вікно дає порожню матрицю, а не помилку', () => {
    const result = new SpectrogramBuffer().render();
    expect(result.cells).toEqual([]);
    expect(result.columns).toBe(0);
  });

  it('відхиляє безглузді параметри', () => {
    expect(() => new SpectrogramBuffer({ maxFrames: 1 })).toThrow(RangeError);
    expect(() => new SpectrogramBuffer({ maxFrames: 5000 })).toThrow(RangeError);
    const buffer = new SpectrogramBuffer();
    buffer.push(frame(0, 440));
    expect(() => buffer.render({ columns: 1 })).toThrow(RangeError);
    expect(() => buffer.render({ rows: 500 })).toThrow(RangeError);
    expect(() => buffer.render({ minHz: 900, maxHz: 100 })).toThrow(RangeError);
  });

  it('відхиляє кадр без часу або з нульовою шириною біна', () => {
    const buffer = new SpectrogramBuffer();
    expect(() => buffer.push({ tMs: Number.NaN, binHz, magnitudes: [1] })).toThrow(TypeError);
    expect(() => buffer.push({ tMs: 0, binHz: 0, magnitudes: [1] })).toThrow(TypeError);
  });
});
