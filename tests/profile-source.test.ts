import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { profileDefinitions } from '../src/data/profiles';

const chromatic = profileDefinitions.find((item) => item.id === 'a-chromatic-5-limit')!;

describe('A-стартова хроматична таблиця', () => {
  it('names every interval the way the source table does', () => {
    const expected = [
      'Чиста прима', 'Мала секунда', 'Велика секунда', 'Мала терція', 'Велика терція',
      'Чиста кварта', 'Збільшена кварта', 'Чиста квінта', 'Мала секста', 'Велика секста',
      'Мала септима', 'Велика септима', 'Чиста октава',
    ];
    const labels = chromatic.notes.map((note) => note.context ?? '');
    for (const name of expected) {
      expect(labels.some((label) => label.startsWith(name)), name).toBe(true);
    }
  });

  it('cites the frame it was checked against, and the frame exists', () => {
    expect(chromatic.source).toContain('NFxDcsCMMnM');
    // A citation to a file that is not in the repository is a promise, not evidence.
    expect(existsSync('docs/faar/frames/table-crop.png')).toBe(true);
  });

  it('keeps the ratios the video prints, in the order it prints them', () => {
    const ratios = chromatic.notes.map((note) => `${note.ratio.numerator}/${note.ratio.denominator}`);
    expect(ratios).toEqual([
      '1/1', '25/24', '9/8', '6/5', '5/4', '4/3', '45/32', '3/2', '8/5', '5/3', '9/5', '15/8', '2/1',
    ]);
  });
});
