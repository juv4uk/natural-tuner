import { existsSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { aliasingLimitCents } from '../src/core/strobe';

const root = fileURLToPath(new URL('..', import.meta.url));
const doc = readFileSync(`${root}/docs/STROBE.md`, 'utf8');

/**
 * Числа в документі — не ілюстрація: за ними ухвалюється, чи варто будувати
 * стробо. Тому вони перевіряються тим самим модулем, який возить застосунок.
 */
describe('Strobe document', () => {
  it('states the principle in frequencies, not in cents', () => {
    expect(doc).toContain('R = |f − f₀|');
  });

  it('quotes the aliasing limits the code actually produces', () => {
    expect(doc).toContain('421 ¢');
    expect(doc).toContain('59 ¢');
    expect(aliasingLimitCents(123.47)).toBeCloseTo(421, 0);
    expect(aliasingLimitCents(880)).toBeCloseTo(59, 0);
  });

  it('admits that the first version of the module was wrong', () => {
    // A document that hides its own correction is worth less than one that shows it.
    expect(doc).toContain('Перша версія цього модуля була хибною');
  });

  it('says what a strobe cannot do, and recommends a secondary role', () => {
    expect(doc).toContain('Меенд');
    expect(doc).toContain('другорядний');
  });

  it('keeps the demo page in the repository', () => {
    const path = `${root}/docs/strobe-demo.html`;
    expect(existsSync(path)).toBe(true);
    expect(statSync(path).size).toBeGreaterThan(3_000);
  });
});
