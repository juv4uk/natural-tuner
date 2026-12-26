import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { CENTS_DASH, formatCents } from '../src/core/cents';

/**
 * Одна форма центів на все сховище.
 *
 * Доти їх було шість, і те саме відхилення читалося по-різному: «+12.3» без
 * одиниці, «+12,3 ¢», «+12¢» без десятих, «12 ¢» без знака, «12,3 ¢» із комою.
 * Число на екрані не збігалося з числом у голосі. Ці проби тримають форму
 * однією, українською: знак «+» для додатного, один знак після коми (кома),
 * пробіл і « ¢».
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
    expect(formatCents(12.34)).toBe('+12,3 ¢');
    expect(formatCents(0)).toBe('0,0 ¢');
    expect(formatCents(-150)).toBe('-150,0 ¢');
  });

  it('округляє половину від нуля (кома в дробі) в обидва боки', () => {
    expect(formatCents(4.25)).toBe('+4,3 ¢');
    expect(formatCents(-4.25)).toBe('-4,3 ¢');
    expect(formatCents(-0.04)).toBe('0,0 ¢');
  });

  it('без одиниці — те саме число, лише без « ¢»', () => {
    // Центр циферблата показує число, а одиницю малює підпис під ним.
    expect(formatCents(12.34, { unit: false })).toBe('+12,3');
    expect(formatCents(-4.25, { unit: false })).toBe('-4,3');
  });

  it('без знака — для розкиду, який не має напрямку', () => {
    expect(formatCents(33.8, { signed: false })).toBe('33,8 ¢');
    expect(formatCents(-33.8, { signed: false })).toBe('-33,8 ¢');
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
    // fileURLToPath, а не .pathname: на Windows .pathname дає «/D:/...»,
    // і join складав «D:\\D:\\a\\...\\src» (ENOENT).
    const root = fileURLToPath(new URL('../src', import.meta.url));
    const owners = sourceFiles(root)
      .filter((path) => /function\s+formatCents\b/.test(readFileSync(path, 'utf8')))
      .map((path) => relative(root, path).split(sep).join('/'));
    expect(owners).toEqual(['core/cents.ts']);
  });
});

describe('одна форма центів у решті чителів', () => {
  it('нахил занять рахує різницю в центах тією самою формою', async () => {
    const { summariseTrend } = await import('../src/core/practice-trend');
    const records = [-2, -1, 0, 1, 2, 10, 12, 11, 13, 14].map((cents, index) => ({
      capturedAt: new Date(Date.UTC(2026, 11, 3, 10, index, 0)).toISOString(),
      measuredFrequencyHz: 220 * 2 ** (cents / 1200),
      centsDeviation: cents,
      instrument: 'bansax',
    }));
    const sentence = summariseTrend(records as never).sentence;
    // Кома, один знак, пробіл і « ¢» — без крапки й без «12 ¢».
    expect(sentence).toMatch(/[0-9]+,[0-9] ¢/);
    expect(sentence).not.toMatch(/[0-9]+\.[0-9] ¢/);
  });

  it('опора A4 показує відхилення від ISO 440 тією самою формою', async () => {
    const { describeReferencePitch } = await import('../src/core/reference-pitch');
    expect(describeReferencePitch(415).sentence).toMatch(/[+-][0-9]+,[0-9] ¢ від ISO 440/);
  });

  it('підпис строба показує центи тією самою формою', async () => {
    const { strobeFrame, strobeCaption } = await import('../src/core/strobe');
    expect(strobeCaption(strobeFrame(440 * 2 ** (12 / 1200), 440, 1000))).toMatch(
      /^[0-9]+,[0-9] ¢ вище$/,
    );
  });
});
