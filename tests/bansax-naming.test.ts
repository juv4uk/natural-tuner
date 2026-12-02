import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('..', import.meta.url));

const canonicalFiles = [
  'docs/BANSAX_ACOUSTIC_METHOD.md',
  'docs/BANSAX_FIELD_STUDY.md',
  'docs/BANSAX_RESEARCH.md',
  'docs/superpowers/plans/2026-12-02-bansax.md',
  'docs/superpowers/specs/2026-12-02-bansax-design.md',
  'tests/bansax-dossier.test.ts',
  'tests/bansax-targets.test.ts',
];

const legacyFiles = [
  'docs/SAXOPHONE_BANSURI_ACOUSTIC_METHOD.md',
  'docs/SAXOPHONE_BANSURI_FIELD_STUDY.md',
  'docs/SAXOPHONE_BANSURI_RESEARCH.md',
  'docs/superpowers/plans/2026-12-02-saxophone-bansuri.md',
  'docs/superpowers/specs/2026-12-02-saxophone-bansuri-design.md',
  'tests/saxophone-bansuri.test.ts',
  'tests/bansuri-targets.test.ts',
];

describe('найменування експериментального інструмента', () => {
  it('зберігає канонічні назви файлів Бансакса', () => {
    const missing = canonicalFiles.filter((path) => !existsSync(`${root}/${path}`));
    expect(missing, `відсутні канонічні файли:\n${missing.join('\n')}`).toEqual([]);
  });

  it('не повертає застарілі назви файлів самого інструмента', () => {
    const present = legacyFiles.filter((path) => existsSync(`${root}/${path}`));
    expect(present, `застарілі шляхи:\n${present.join('\n')}`).toEqual([]);
  });

  it('не перейменовує дослідження традиційної бансурі на назву нашого гібрида', () => {
    expect(existsSync(`${root}/docs/INDIAN_BANSURI_HYBRID_RESEARCH.md`)).toBe(true);
  });
});
