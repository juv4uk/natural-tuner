import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('..', import.meta.url));
const html = readFileSync(`${root}/index.html`, 'utf8');
const protocol = readFileSync(`${root}/docs/FIELD-SESSION-PROTOCOL.md`, 'utf8');

/**
 * Тести перевіряють, що код робить задумане. Вони не перевіряють, чи зручно
 * грати. Тому протокол польової сесії — це не документація заради документації,
 * а єдиний спосіб отримати ті дані.
 */
describe('Field session', () => {
  it('keeps the protocol in the repository', () => {
    expect(existsSync(`${root}/docs/FIELD-SESSION-PROTOCOL.md`)).toBe(true);
    expect(protocol.length).toBeGreaterThan(1_500);
  });

  it('asks the four questions the app cannot answer about itself', () => {
    expect(html).toContain('id="field-session"');
    expect(protocol).toContain('Чи видно цифри з відстані гри');
    expect(protocol).toContain('Чи тримається екран увімкненим');
    expect(protocol).toContain('Чи не дрижить стрілка');
    expect(protocol).toContain('Чи встигає');
  });

  it('sends the answers somewhere durable instead of leaving them in the head', () => {
    expect(protocol).toContain('Примітки / умови');
    expect(protocol).toContain('CSV');
  });

  it('says what the session will not establish', () => {
    // A protocol that promises everything is a protocol nobody trusts.
    expect(protocol).toContain('Чого ця сесія НЕ дасть');
    expect(protocol).toContain('177,5');
  });

  it('does not claim the app can wake the screen, because it cannot', () => {
    expect(protocol).toContain('не будить екран');
  });
});
