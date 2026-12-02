import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('..', import.meta.url));
const script = readFileSync(root + '/scripts/check-duplicate-prs.sh', 'utf8');

describe('перевірка файлових перетинів відкритих PR', () => {
  it('не маскує відсутній base ref як чистий diff', () => {
    expect(script).toContain('git rev-parse --verify "$base^{commit}"');
    expect(script).toContain('Базове посилання');
    expect(script).toContain('exit 2');
  });

  it('перевіряє всі сторінки списку відкритих PR і звітує про помилки gh', () => {
    expect(script).toContain('--limit 1000');
    expect(script).toContain('Не вдалося отримати список відкритих PR');
    expect(script).toContain('Не вдалося прочитати файли PR');
  });

  it('залишає звичайний режим інформаційним, а --strict — явним гейтом', () => {
    expect(script).toContain('--strict');
    expect(script).toContain('if [ "$strict" -eq 1 ]');
    expect(script).toContain('exit 1');
    expect(script).toContain('рішення про дублікат залишається за людиною');
  });
});
