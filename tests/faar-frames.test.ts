import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('..', import.meta.url));
const doc = readFileSync(`${root}/docs/FAAR_VIDEO_ANALYSIS.md`, 'utf8');

/**
 * Кадри належать авторові відео, тому в репозиторії їх немає. Доказом лишається
 * точна адреса кожного кадру й контрольна сума, за якою його можна звірити.
 */
describe('FaaR video frames', () => {
  const list = readFileSync(`${root}/docs/faar/frames/README.md`, 'utf8');
  const frames = ['maxresdefault.jpg', 'maxres1.jpg', 'maxres2.jpg', 'maxres3.jpg'];

  it('links every frame to its source from the analysis document', () => {
    for (const name of frames) {
      expect(doc, name).toContain(`https://i.ytimg.com/vi/NFxDcsCMMnM/${name}`);
    }
  });

  it('records a checksum for every frame', () => {
    for (const name of frames) {
      const row = list.split('\n').find((line) => line.includes(`NFxDcsCMMnM/${name}) |`));
      expect(row, name).toMatch(/`[0-9a-f]{64}`/);
    }
  });

  it('does not store images taken from other people\'s videos', () => {
    for (const directory of ['faar-frames', 'faar/frames', 'bras/frames', 'erik/frames']) {
      const path = `${root}/docs/${directory}`;
      const images = existsSync(path) ? readdirSync(path).filter((name) => /\.(jpe?g|png|webp)$/i.test(name)) : [];
      expect(images, directory).toEqual([]);
    }
  });

  it('states the limits of the capture method instead of implying a full breakdown', () => {
    expect(doc).toContain('Обмеження методу');
    expect(doc).toContain('не покадровий розбір');
  });
});
