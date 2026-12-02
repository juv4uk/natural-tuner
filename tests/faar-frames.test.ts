import { existsSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('..', import.meta.url));
const doc = readFileSync(`${root}/docs/FAAR_VIDEO_ANALYSIS.md`, 'utf8');

/**
 * Кадри — це доказ, а не ілюстрація. Тому перевіряється, що вони справді
 * лежать у репозиторії, що це зображення, і що документ на них посилається.
 */
describe('FaaR video frames', () => {
  const frames = [
    '01-title-composite.jpg',
    '02-lissajous-25pct.jpg',
    '03-spectrum-216hz-50pct.jpg',
    '04-cmb-75pct.jpg',
  ];

  it('keeps every captured frame in the repository', () => {
    for (const name of frames) {
      const path = `${root}/docs/faar-frames/${name}`;
      expect(existsSync(path), name).toBe(true);
      expect(statSync(path).size).toBeGreaterThan(20_000);
    }
  });

  it('keeps them as real JPEG images, not renamed text', () => {
    for (const name of frames) {
      const head = readFileSync(`${root}/docs/faar-frames/${name}`).subarray(0, 2);
      expect([...head], name).toEqual([0xff, 0xd8]);
    }
  });

  it('links every frame from the analysis document', () => {
    for (const name of frames) {
      expect(doc, name).toContain(`faar-frames/${name}`);
    }
  });

  it('states the limits of the capture method instead of implying a full breakdown', () => {
    expect(doc).toContain('Обмеження методу');
    expect(doc).toContain('не покадровий розбір');
  });
});
