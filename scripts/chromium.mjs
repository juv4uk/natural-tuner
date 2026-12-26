/**
 * Пошук Chromium для smoke-скриптів: одне місце на всі дванадцять.
 *
 * Доти кожен скрипт тримав свою копію списку, і всі дванадцять знали лише
 * теки Linux. Власник працює на Windows, де Chrome і Edge лежать зовсім
 * в інших теках, тож `npm run ui:smoke` там падав з «No Chromium found»
 * ще до першої перевірки.
 */
import { execFileSync } from 'node:child_process';

/** Кандидати в порядку спроби: змінна середовища, тоді типові теки Linux і Windows. */
export function chromiumCandidates(env = process.env) {
  return [
    env.CHROMIUM_PATH,
    // GitHub's ubuntu-latest ships Google Chrome, not a `chromium` binary.
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/local/bin/chromium',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ].filter(Boolean);
}

/** Перший кандидат, який відповідає на --version. */
export function findChromium(env = process.env) {
  for (const candidate of chromiumCandidates(env)) {
    try {
      execFileSync(candidate, ['--version'], { stdio: 'ignore' });
      return candidate;
    } catch {
      /* наступний */
    }
  }
  throw new Error('Не знайдено Chromium. Вкажіть CHROMIUM_PATH.');
}
