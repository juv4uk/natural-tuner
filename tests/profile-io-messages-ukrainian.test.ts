import { describe, expect, it } from 'vitest';
import { parseProfileDefinition } from '../src/core/profile-io';

/**
 * Повідомлення про помилки бачить користувач, а не лише розробник.
 *
 * Інтерфейс застосунку український, тому англійське «must be a positive safe
 * integer» посеред українського екрана — це не дрібниця: людина, яка імпортує
 * зіпсований профіль, має зрозуміти, що саме не так.
 *
 * Перевіряю лише помилки перевірки (TypeError). Помилка розбору JSON
 * (SyntaxError) містить текст самого браузера, і його перекласти не можна.
 */
const base = {
  format: 'natural-tuner-profile',
  version: 1,
  id: 'probe',
  name: 'Проба',
  description: 'перевірка',
  tonicLabel: 'C',
  source: 'тест',
  anchor: { numerator: 1, denominator: 1 },
  notes: [{ id: 'c4', degree: '1', label: 'C4', octave: 4, ratio: { numerator: 1, denominator: 1 } }],
};

function messageOf(mutate: (document: Record<string, unknown>) => void): string {
  const document = JSON.parse(JSON.stringify(base)) as Record<string, unknown>;
  mutate(document);
  try {
    parseProfileDefinition(JSON.stringify(document));
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
  throw new Error('очікували помилку, а профіль пройшов перевірку');
}

describe('повідомлення про помилки профілю — українською', () => {
  const cases: Array<[string, (document: Record<string, unknown>) => void]> = [
    ['чужий формат', (d) => { d.format = 'other'; }],
    ['чужа версія', (d) => { d.version = 99; }],
    ['порожня назва', (d) => { d.name = ''; }],
    ['не скорочений дріб', (d) => {
      (d.notes as Array<Record<string, unknown>>)[0]!.ratio = { numerator: 2, denominator: 4 };
    }],
    ['нульовий чисельник', (d) => {
      (d.notes as Array<Record<string, unknown>>)[0]!.ratio = { numerator: 0, denominator: 1 };
    }],
    ['октава поза межами', (d) => {
      (d.notes as Array<Record<string, unknown>>)[0]!.octave = 99;
    }],
    ['повторений id', (d) => {
      const notes = d.notes as Array<Record<string, unknown>>;
      notes.push({ ...notes[0] });
    }],
    ['зайве поле', (d) => { d.somethingElse = true; }],
  ];

  for (const [name, mutate] of cases) {
    it(`«${name}» — українською`, () => {
      const message = messageOf(mutate);
      expect(message, `повідомлення без кирилиці: «${message}»`).toMatch(/[а-яїієґ]/i);
      // Англійські службові звороти не мають протікати в інтерфейс.
      expect(message).not.toMatch(/must be|unsupported|duplicate|invalid/i);
    });
  }
});
