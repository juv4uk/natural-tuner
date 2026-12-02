import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { resolveDialKey } from '../src/core/dial-keyboard';

const root = fileURLToPath(new URL('..', import.meta.url));
const main = readFileSync(`${root}/src/main.ts`, 'utf8');

/**
 * Клавіатура циферблата перевіряється **рішенням**, а не рядками у вихідному
 * файлі. Попередні тести шукали `event.key === 'ArrowRight'` у `main.ts` — вони
 * ламалися від безпечного перейменування й проходили, якщо обробник ніколи не
 * викликався.
 */
describe('Dial keyboard decisions', () => {
  it('moves right and down to the next degree, wrapping at the end', () => {
    expect(resolveDialKey('ArrowRight', 0, 12)).toEqual({ kind: 'focus', index: 1 });
    expect(resolveDialKey('ArrowDown', 11, 12)).toEqual({ kind: 'focus', index: 0 });
  });

  it('moves left and up to the previous degree, wrapping at the start', () => {
    expect(resolveDialKey('ArrowLeft', 5, 12)).toEqual({ kind: 'focus', index: 4 });
    expect(resolveDialKey('ArrowUp', 0, 12)).toEqual({ kind: 'focus', index: 11 });
  });

  it('jumps to the ends with Home and End', () => {
    expect(resolveDialKey('Home', 7, 12)).toEqual({ kind: 'focus', index: 0 });
    expect(resolveDialKey('End', 7, 12)).toEqual({ kind: 'focus', index: 11 });
  });

  it('activates with Enter and with Space', () => {
    expect(resolveDialKey('Enter', 3, 12)).toEqual({ kind: 'activate' });
    expect(resolveDialKey(' ', 3, 12)).toEqual({ kind: 'activate' });
  });

  it('leaves every other key alone, so typing still works', () => {
    for (const key of ['a', 'Tab', 'Escape', 'PageUp', 'Shift']) {
      expect(resolveDialKey(key, 0, 12), key).toEqual({ kind: 'ignore' });
    }
  });

  it('ignores everything when there are no markers', () => {
    expect(resolveDialKey('ArrowRight', 0, 0)).toEqual({ kind: 'ignore' });
  });

  it('refuses an index outside the dial instead of returning nonsense', () => {
    expect(() => resolveDialKey('ArrowRight', 12, 12)).toThrow(RangeError);
    expect(() => resolveDialKey('ArrowRight', -1, 12)).toThrow(RangeError);
  });
});

describe('Dial keyboard wiring', () => {
  it('keeps the dial to a single tab stop', () => {
    // Every marker used to be tabbable, so Tab had to be pressed once per degree.
    expect(main).not.toMatch(/marker\.setAttribute\('tabindex', '0'\)/);
    expect(main).toContain("marker.setAttribute('tabindex', '-1')");
    expect(main).toContain('setRovingTabStop(');
  });

  it('puts the tab stop on the current target, not always on the first degree', () => {
    expect(main).toMatch(/syncDialTabStop\(\);/);
    expect(main).toMatch(/syncDialTabStop\(\);/);
    expect(main).toMatch(/includes\(currentTarget\.id\)/);
  });

  it('delegates the decision instead of branching on key names in the handler', () => {
    expect(main).toContain('resolveDialKey(');
    // The old handler compared key names inline; that is what made it untestable.
    expect(main).not.toContain("event.key === 'ArrowRight'");
  });
});
