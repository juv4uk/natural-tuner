import { describe, expect, it } from 'vitest';
import type { Spectrum } from '../src/audio/spectrum';
import {
  createSpectrogramBuffer,
  frequencyForRow,
  levelToRgb,
  pushSpectrum,
  renderSpectrogram,
  rowForFrequency,
} from '../src/core/spectrogram';

const RANGE = { minHz: 100, maxHz: 4000, width: 8, height: 16, minDb: -80, maxDb: 0 };

function spectrumWith(peaks: { hz: number; magnitude: number }[], binHz = 10): Spectrum {
  const magnitudes = new Float64Array(512);
  for (const peak of peaks) {
    magnitudes[Math.round(peak.hz / binHz)] = peak.magnitude;
  }
  return { binHz, magnitudes, fftSize: 1024 };
}

describe('спектрограма: вісь частот', () => {
  it('на логарифмічній осі октава займає однакову висоту', () => {
    const buffer = createSpectrogramBuffer({ ...RANGE, logFrequency: true });
    const low = rowForFrequency(buffer, 200) - rowForFrequency(buffer, 100);
    const high = rowForFrequency(buffer, 800) - rowForFrequency(buffer, 400);
    // Обидві пари — октава, тому різниця в рядках мусить бути однакова (у межах
    // одного рядка, бо рядки дискретні).
    expect(Math.abs(low - high)).toBeLessThanOrEqual(1);
  });

  it('на лінійній осі октава вгорі займає менше рядків', () => {
    const buffer = createSpectrogramBuffer({ ...RANGE, logFrequency: false });
    const low = rowForFrequency(buffer, 200) - rowForFrequency(buffer, 100);
    const high = rowForFrequency(buffer, 800) - rowForFrequency(buffer, 400);
    expect(high).toBeGreaterThan(low);
  });

  it('частота рядка обертає позицію рядка', () => {
    const buffer = createSpectrogramBuffer({ ...RANGE, logFrequency: true });
    for (const row of [0, 5, 10, 15]) {
      expect(rowForFrequency(buffer, frequencyForRow(buffer, row))).toBe(row);
    }
  });

  it('частоти поза діапазоном прилипають до країв, а не падають', () => {
    const buffer = createSpectrogramBuffer(RANGE);
    expect(rowForFrequency(buffer, 10)).toBe(0);
    expect(rowForFrequency(buffer, 20000)).toBe(buffer.height - 1);
  });
  it('частоти поза діапазоном не потрапляють на крайні рядки', () => {
    const buffer = createSpectrogramBuffer({ ...RANGE, minHz: 200, maxHz: 1000 });
    pushSpectrum(buffer, spectrumWith([
      { hz: 50, magnitude: 10 },
      { hz: 5000, magnitude: 5 },
    ]));
    const column = (buffer.cursor - 1 + buffer.width) % buffer.width;
    const offset = column * buffer.height;
    for (let row = 0; row < buffer.height; row += 1) {
      expect(buffer.data[offset + row]).toBe(buffer.minDb);
    }
  });

  it('нормалізує рівень лише за піками всередині видимого діапазону', () => {
    const buffer = createSpectrogramBuffer({ ...RANGE, minHz: 200, maxHz: 1000 });
    pushSpectrum(buffer, spectrumWith([
      { hz: 50, magnitude: 100 },
      { hz: 500, magnitude: 0.5 },
      { hz: 5000, magnitude: 10 },
    ]));
    const column = (buffer.cursor - 1 + buffer.width) % buffer.width;
    const row = rowForFrequency(buffer, 500);
    expect(buffer.data[column * buffer.height + row]).toBeCloseTo(0, 5);
  });


});

describe('спектрограма: запис кадрів', () => {
  it('сильний пік освітлює рядок своєї частоти', () => {
    const buffer = createSpectrogramBuffer({ ...RANGE, width: 4, height: 16 });
    pushSpectrum(buffer, spectrumWith([{ hz: 1000, magnitude: 1 }]));
    const row = rowForFrequency(buffer, 1000);
    const column = (buffer.cursor - 1 + buffer.width) % buffer.width;
    const value = buffer.data[column * buffer.height + row]!;
    expect(value).toBeCloseTo(0, 5); // пік = 0 дБ відносно себе
  });

  it('тихий кадр і гучний дають однакову картину: рівні відносні', () => {
    const quiet = createSpectrogramBuffer({ ...RANGE, width: 4, height: 16 });
    const loud = createSpectrogramBuffer({ ...RANGE, width: 4, height: 16 });
    pushSpectrum(quiet, spectrumWith([{ hz: 1000, magnitude: 0.001 }]));
    pushSpectrum(loud, spectrumWith([{ hz: 1000, magnitude: 1 }]));
    expect(Array.from(quiet.data)).toEqual(Array.from(loud.data));
  });

  it('тиша записує порожню колонку на підлозі', () => {
    const buffer = createSpectrogramBuffer({ ...RANGE, width: 4, height: 8 });
    pushSpectrum(buffer, null);
    expect(buffer.data.every((value) => value === RANGE.minDb)).toBe(true);
    expect(buffer.filled).toBe(1);
  });

  it('буфер не росте: старі кадри перезаписуються', () => {
    const buffer = createSpectrogramBuffer({ ...RANGE, width: 4, height: 8 });
    for (let i = 0; i < 10; i += 1) pushSpectrum(buffer, null);
    expect(buffer.filled).toBe(4);
    expect(buffer.overwritten).toBe(6);
    expect(buffer.data.length).toBe(4 * 8);
  });

  it('відкидає безглузді розміри замість тихої поломки', () => {
    expect(() => createSpectrogramBuffer({ minHz: 0, maxHz: 4000 })).toThrow(RangeError);
    expect(() => createSpectrogramBuffer({ minHz: 400, maxHz: 100 })).toThrow(RangeError);
    expect(() => createSpectrogramBuffer({ minHz: 100, maxHz: 400, width: 1 })).toThrow(RangeError);
    expect(() => createSpectrogramBuffer({ minHz: 100, maxHz: 400, minDb: 0, maxDb: -10 })).toThrow(RangeError);
  });
});

describe('спектрограма: малювання', () => {
  it('порожній буфер майже чорний', () => {
    const buffer = createSpectrogramBuffer({ ...RANGE, width: 4, height: 4 });
    const pixels = renderSpectrogram(buffer);
    expect(pixels.length).toBe(4 * 4 * 4);
    for (let i = 0; i < pixels.length; i += 4) {
      expect(pixels[i]).toBeLessThan(30);
    }
  });

  it('сильний кадр дає світлі пікселі у своєму рядку', () => {
    const buffer = createSpectrogramBuffer({ ...RANGE, width: 2, height: 8 });
    pushSpectrum(buffer, spectrumWith([{ hz: 1000, magnitude: 1 }]));
    const pixels = renderSpectrogram(buffer);
    const row = rowForFrequency(buffer, 1000);
    const canvasRow = buffer.height - 1 - row;
    const index = (canvasRow * buffer.width + 1) * 4;
    expect(pixels[index]).toBeGreaterThan(150);
  });

  it('шкала рівнів монотонна і не виходить за межі', () => {
    const dark = levelToRgb(-80, -80, 0);
    const mid = levelToRgb(-40, -80, 0);
    const bright = levelToRgb(0, -80, 0);
    expect(dark[0]).toBeLessThan(mid[0]);
    expect(mid[0]).toBeLessThan(bright[0]);
    for (const channel of levelToRgb(50, -80, 0)) expect(channel).toBeLessThanOrEqual(255);
    for (const channel of levelToRgb(-500, -80, 0)) expect(channel).toBeGreaterThanOrEqual(0);
  });
});
