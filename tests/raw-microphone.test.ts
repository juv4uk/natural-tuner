import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (path: string) => readFileSync(`${root}/${path}`, 'utf8');

/**
 * Кожне місце, де сторінка бере мікрофон, мусить просити **необроблений** звук.
 *
 * `echoCancellation` і `noiseSuppression` придушують саме те, що ці подання
 * показують: гармоніки, які тримають тембр, і шум атаки тростини. `autoGainControl`
 * вирівнює гучність, і різниця між тихою й голосною нотою зникає.
 *
 * Перевірка структурна: вона читає код і дивиться, що поруч із `getUserMedia`
 * стоять усі три вимкнені прапорці. Це не текстовий тест на прозу — це інваріант,
 * який легко порушити однією правкою й важко помітити оком.
 */
const PAGES_WITH_MICROPHONE = [
  'experiments/sound-views/main.ts',
  'prototypes/circular-waveform.html',
  'prototypes/sound-views.html',
];

describe('Raw microphone', () => {
  it('asks the browser to leave the signal alone wherever a microphone is opened', () => {
    const offenders: string[] = [];

    for (const page of PAGES_WITH_MICROPHONE) {
      const source = read(page);
      if (!source.includes('getUserMedia')) continue;

      for (const flag of ['echoCancellation', 'noiseSuppression', 'autoGainControl']) {
        // Прапорець мусить бути присутній і вимкнений.
        const pattern = new RegExp(`${flag}\\s*:\\s*false`);
        if (!pattern.test(source)) offenders.push(`${page}: ${flag}`);
      }
    }

    expect(offenders).toEqual([]);
  });

  it('does not fall back to bare { audio: true }', () => {
    const offenders = PAGES_WITH_MICROPHONE.filter((page) => {
      const source = read(page);
      return source.includes('getUserMedia') && /getUserMedia\(\s*\{\s*audio:\s*true\s*\}/.test(source);
    });
    // `audio: true` приймає всі утиски браузера за замовчуванням.
    expect(offenders).toEqual([]);
  });
});
