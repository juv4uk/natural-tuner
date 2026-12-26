import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CENTS_DASH, formatCents } from '../src/core/cents';

/**
 * Одна форма центів на все сховище.
 *
 * Доти їх було шість, і те саме відхилення читалося по-різному: «+12.3» без
 * одиниці, «+12.3 ¢», «+12¢» без десятих, «12 ¢» без знака, «12,3 ¢» із комою.
 * Число на екрані не збігалося з числом у голосі. Ці проби тримають форму
 * однією: знак «+» для додатного, один знак після коми, крапка, пробіл і « ¢».
 */

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) out.push(...sourceFiles(path));
    else if (path.endsWith('.ts')) out.push(path);
  }
  return out;
}

describe('формат центів', () => {
  it('додає знак, один знак після коми й одиницю', () => {
    expect(formatCents(12.34)).toBe('+12.3 ¢');
    expect(formatCents(0)).toBe('0.0 ¢');
    expect(formatCents(-150)).toBe('-150.0 ¢');
  });

  it('округляє половину від нуля в обидва боки', () => {
    expect(formatCents(4.25)).toBe('+4.3 ¢');
    expect(formatCents(-4.25)).toBe('-4.3 ¢');
    expect(formatCents(-0.04)).toBe('0.0 ¢');
  });

  it('без одиниці — те саме число, лише без « ¢»', () => {
    // Центр циферблата показує число, а одиницю малює підпис під ним.
    expect(formatCents(12.34, { unit: false })).toBe('+12.3');
    expect(formatCents(-4.25, { unit: false })).toBe('-4.3');
  });

  it('без знака — для розкиду, який не має напрямку', () => {
    expect(formatCents(33.8, { signed: false })).toBe('33.8 ¢');
    expect(formatCents(-33.8, { signed: false })).toBe('-33.8 ¢');
  });

  it('замість відсутнього числа дає прочерк', () => {
    expect(formatCents(null)).toBe(CENTS_DASH);
    expect(formatCents(null, { missing: '' })).toBe('');
    expect(formatCents(Number.NaN)).toBe(CENTS_DASH);
  });

  it('озвучене число збігається з числом на екрані', () => {
    for (const cents of [12.34, -150, 0, 5, -7.06]) {
      expect(formatCents(cents)).toContain(formatCents(cents, { unit: false }));
    }
  });

  it('у сховищі лише одна реалізація — у core/cents.ts', () => {
    const root = new URL('../src', import.meta.url).pathname;
    const owners = sourceFiles(root)
      .filter((path) => /function\s+formatCents\b/.test(readFileSync(path, 'utf8')))
      .map((path) => relative(root, path));
    expect(owners).toEqual(['core/cents.ts']);
  });
});
