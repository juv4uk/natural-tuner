import { describe, expect, it } from 'vitest';
import { rovingIndex, rovingMoveForKey, rovingTabStop } from '../src/core/roving';

describe('клавіші в групі маркерів', () => {
  it('читає стрілки й Home/End як переміщення', () => {
    expect(rovingMoveForKey('ArrowRight')).toBe('next');
    expect(rovingMoveForKey('ArrowDown')).toBe('next');
    expect(rovingMoveForKey('ArrowLeft')).toBe('previous');
    expect(rovingMoveForKey('ArrowUp')).toBe('previous');
    expect(rovingMoveForKey('Home')).toBe('first');
    expect(rovingMoveForKey('End')).toBe('last');
  });

  it('не чіпає клавіші, які належать іншим обробникам', () => {
    for (const key of ['Enter', ' ', 'Tab', 'Escape', 'a', 'F1']) {
      expect(rovingMoveForKey(key), key).toBeNull();
    }
  });
});

describe('індекс у групі', () => {
  it('рухається вперед і назад', () => {
    expect(rovingIndex(0, 12, 'next')).toBe(1);
    expect(rovingIndex(1, 12, 'previous')).toBe(0);
  });

  it('переходить по колу в обидва боки', () => {
    // На круговому циферблаті «після останнього» — це перший: зупинка на краю
    // читалась би як поломка, а не як межа списку.
    expect(rovingIndex(11, 12, 'next')).toBe(0);
    expect(rovingIndex(0, 12, 'previous')).toBe(11);
  });

  it('стрибає на початок і кінець', () => {
    expect(rovingIndex(7, 12, 'first')).toBe(0);
    expect(rovingIndex(3, 12, 'last')).toBe(11);
  });

  it('не вигадує елемент, коли їх немає', () => {
    expect(rovingIndex(0, 0, 'next')).toBe(-1);
    expect(rovingTabStop(0, 0)).toBe(-1);
  });

  it('з одним елементом лишається на ньому', () => {
    expect(rovingIndex(0, 1, 'next')).toBe(0);
    expect(rovingIndex(0, 1, 'previous')).toBe(0);
  });

  it('виправляє індекс, що вийшов за межі групи', () => {
    // Група перебудувалась (змінився профіль) і попередній індекс більше не існує.
    expect(rovingIndex(99, 12, 'next')).toBe(1);
    expect(rovingIndex(-5, 12, 'previous')).toBe(11);
  });

  it('нічого не робить, коли клавіша не наша', () => {
    expect(rovingIndex(3, 12, null)).toBe(-1);
  });
});

describe('елемент у порядку Tab', () => {
  it('це активна ціль, якщо вона серед маркерів', () => {
    // Tab має приводити туди, де користувач зупинився, а не на початок кола.
    expect(rovingTabStop(4, 12)).toBe(4);
  });

  it('це перший маркер, якщо цілі серед них немає', () => {
    expect(rovingTabStop(-1, 12)).toBe(0);
    expect(rovingTabStop(12, 12)).toBe(0);
  });
});
