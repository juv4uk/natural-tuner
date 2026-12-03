import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Точність вимірювання — єдина властивість, заради якої тюнер існує.
 * Скрипт мусить лишатися таким, що справді ловить похибку, а не просто
 * друкує числа.
 */
const script = readFileSync(resolve(process.cwd(), 'scripts/pitch-accuracy.mjs'), 'utf8');

describe('pitch accuracy contract', () => {
  it('генерує тон відомої висоти, а не бере запис', () => {
    expect(script).toContain('function writeSine');
    expect(script).toContain('--use-file-for-fake-audio-capture');
  });

  it('порівнює з очікуваною висотою, а не з тим, що саме згенерував', () => {
    // Інакше тест згоджується сам із собою: підкинутий тон пройде.
    expect(script).toContain('expectHz');
    expect(script).toContain('playHz');
  });

  it('має допуск у центах, а не «приблизно»', () => {
    expect(script).toContain('TOLERANCE_CENTS');
    expect(script).toContain('process.exit(1)');
  });

  it('читає після прогріву детектора, а не перший кадр', () => {
    // Перший відлік на 432 Гц був 432,8 — це перехідний процес згладжування.
    expect(script).toContain('readings');
  });
});
