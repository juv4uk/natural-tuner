import { describe, expect, it } from 'vitest';
import { beatingBetween, wolfMap } from '../src/core/beating';
import { stepMap } from '../src/core/step-map';
import { buildProfilesById } from '../src/data/profiles';

/**
 * Незалежні перевірки злитих модулів.
 *
 * Тести в `beating.test.ts` і `step-map.test.ts` перевіряють модулі проти їхніх
 * же припущень. Цей файл перевіряє їх проти **зовнішньої** формули, яку можна
 * порахувати руками: швидкість биття розстроєної квінти дорівнює різниці третьої
 * гармоніки нижньої ноти й другої верхньої. Якщо модуль зіпсується, ці тести
 * упадуть навіть тоді, коли його власні тести лишаться зеленими.
 */

const A4 = 432;

describe('біття проти незалежної формули', () => {
  // Для квінти, розтягнутої на δ центів, партикули 3f та 2g розходяться на
  // |3f − 2g| герців. Це не та сама формула, що в модулі: тут немає ні перебору
  // гармонік, ні вікна в центах — лише два доданки.
  for (const cents of [2, 5, 10, 20]) {
    it(`розстроєна квінта +${cents} ¢ б'є з передбачуваною швидкістю`, () => {
      const stretched = A4 * Math.pow(2, (701.955 + cents) / 1200);
      const report = beatingBetween(A4, stretched);
      const expected = Math.abs(3 * A4 - 2 * stretched);
      expect(report.slowestBeatHz).not.toBeNull();
      expect(report.slowestBeatHz!).toBeCloseTo(expected, 2);
      expect(report.audible!.lowerHarmonic).toBe(3);
      expect(report.audible!.upperHarmonic).toBe(2);
    });
  }

  for (const [n, d] of [
    [3, 2],
    [5, 4],
    [6, 5],
    [4, 3],
    [8, 5],
    [5, 3],
    [9, 5],
    [15, 8],
  ] as [number, number][]) {
    it(`чисте відношення ${n}/${d} не б'є`, () => {
      const report = beatingBetween(A4, (A4 * n) / d);
      expect(report.audible).toBeNull();
      expect(report.slowestBeatHz).toBeNull();
    });
  }
});

describe('карта кроків проти реального діапазону профілю', () => {
  const profiles = buildProfilesById(A4);

  it('сума кроків дорівнює відстані від першої ноти до останньої', () => {
    // Це не тавтологія: кроки рахуються попарно з заокругленням до півтонів,
    // а діапазон — одним логарифмом. Розбіжність означала б помилку в будь-якому
    // з двох місць.
    let checked = 0;
    for (const [id, profile] of profiles) {
      const notes = profile.notes.map((n) => ({ label: n.label, frequencyHz: n.frequencyHz }));
      if (notes.length < 3) continue;
      const map = stepMap(notes);
      const sum = map.steps.reduce((total, step) => total + step.cents, 0);
      const span = 1200 * Math.log2(
        notes[notes.length - 1].frequencyHz / notes[0].frequencyHz,
      );
      expect(Math.abs(sum - span), `профіль ${id}`).toBeLessThan(0.01);
      checked += 1;
    }
    expect(checked).toBeGreaterThan(5);
  });

  it('звичайні профілі не мають кроків за октаву', () => {
    // Профіль `odd-harmonics` — не гама, а ряд гармонік: його «кроки» 1f→3f
    // дорівнюють 1901.96 ¢ за побудовою. Для нього перевірка не має сенсу, і
    // вдавати, що має, означало б підганяти тест під бажаний результат.
    for (const [id, profile] of profiles) {
      if (id.includes('odd-harmonics')) continue;
      const notes = profile.notes.map((n) => ({ label: n.label, frequencyHz: n.frequencyHz }));
      if (notes.length < 3) continue;
      for (const step of stepMap(notes).steps) {
        expect(Math.abs(step.cents), `профіль ${id}: ${step.fromLabel}→${step.toLabel}`).toBeLessThan(1200);
      }
    }
  });
});

describe('карта інтервалів проти відомих відношень', () => {
  const profiles = buildProfilesById(A4);

  it('знаходить чисту квінту в мажорному профілі', () => {
    const profile = profiles.get('c-major-5-limit')!;
    const map = wolfMap(profile.notes.map((n) => ({ label: n.label, frequencyHz: n.frequencyHz })));
    const fifth = map.intervals.find((i) => i.nearestRatio === '3/2');
    expect(fifth).toBeDefined();
    expect(Math.abs(fifth!.deviationCents)).toBeLessThan(0.01);
    // Чиста квінта не б'є: партикули 3:2 збігаються.
    expect(fifth!.beatHz).toBeNull();
  });

  it('не називає чисту квінту розстроєною', () => {
    const profile = profiles.get('c-major-5-limit')!;
    const map = wolfMap(profile.notes.map((n) => ({ label: n.label, frequencyHz: n.frequencyHz })));
    const worst = map.intervals[0];
    expect(Math.abs(worst.deviationCents)).toBeLessThan(0.01);
  });
});
