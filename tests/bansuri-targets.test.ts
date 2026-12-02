import { describe, expect, it } from 'vitest';
import { buildProfiles } from '../src/data/profiles';
import { nearestDegree } from '../src/core/scale';
import { centsBetween } from '../src/core/cents';

/**
 * Цілі строю з паспорта інструмента мають знаходитися в активному профілі.
 *
 * `docs/SAXOPHONE_BANSURI.md` зберігає дві робочі частотні цілі нашого
 * саксафона-бансурі: F♯3 = 180 Гц і G3 = 194,4 Гц, з відношенням 27/25.
 * Їхні назви як swara (наприклад, tivra Ma або Pa) не призначаються, доки
 * не зафіксовано реальну Sa та правила конкретної раги.
 *
 * Профіль «A-стартова хроматична таблиця» починається з A3 = 216 Гц, тобто
 * обидві цілі лежать **нижче** його найнижчої ноти. Це не помилка: тюнер
 * зіставляє за інтервальним вмістом, а не за абсолютною висотою, і повертає
 * октавний зсув. Тест фіксує саме це — інакше наступний читач коду вирішить,
 * що 180 Гц «немає в профілі», і шукатиме неіснуючу діру.
 *
 * Значення взяті з паспорта, не вигадані: 216 × 5/6 = 180, 216 × 9/10 = 194,4,
 * а 194,4 / 180 = 27/25.
 */

const A_STARTING = 'A-стартова';

function profile() {
  const found = buildProfiles(432).find((candidate) => candidate.name.includes(A_STARTING));
  if (!found) throw new Error('A-стартовий профіль зник із набору');
  return found;
}

describe('цілі строю саксафона-бансурі в активному профілі', () => {
  it('профіль починається з A3 = 216 Гц', () => {
    const frequencies = profile().notes.map((note) => note.frequencyHz);
    expect(Math.min(...frequencies)).toBeCloseTo(216, 6);
  });

  it('F♯3 = 180 Гц зіставляється з F♯4 октавою нижче, без відхилення', () => {
    const match = nearestDegree(profile().notes, 180);
    expect(match).not.toBeNull();
    expect(match!.note.label).toBe('F♯4');
    expect(match!.octaveShift).toBe(-1);
    expect(match!.cents).toBeCloseTo(0, 6);
    expect(match!.targetFrequencyHz).toBeCloseTo(180, 6);
  });

  it('G3 = 194,4 Гц зіставляється з G4 октавою нижче, без відхилення', () => {
    const match = nearestDegree(profile().notes, 194.4);
    expect(match).not.toBeNull();
    expect(match!.note.label).toBe('G4');
    expect(match!.octaveShift).toBe(-1);
    expect(match!.cents).toBeCloseTo(0, 6);
    expect(match!.targetFrequencyHz).toBeCloseTo(194.4, 6);
  });

  it('відношення між двома цілями — 27/25, а не 100 центів', () => {
    // Паспорт стверджує 27/25 ≈ 133,24 ¢. Якщо профіль колись замінять на
    // рівномірний, це стане 100 ¢ і тест це покаже.
    const cents = centsBetween(194.4, 180);
    expect(cents).toBeCloseTo(133.238, 2);
    expect(Math.abs(cents - 100)).toBeGreaterThan(30);
  });
});
