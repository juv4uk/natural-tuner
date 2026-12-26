import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('..', import.meta.url));

/**
 * Проба, що кличе bash, на Windows падає через саму себе.
 *
 * Власник працює на Windows. Там немає `bash`, а підставні `git` і `gh`,
 * написані як сценарії bash, не виконуються зовсім: проба, яка перевіряє
 * чужу логіку, червоніла б не через код. Таку пробу чесно пропускають
 * (`describe.skipIf(process.platform === 'win32')`), а не лишають червоною.
 *
 * Ця перевірка статична й працює на будь-якій системі: вона читає джерела
 * проб і smoke-скриптів і стежить, щоб новий bash-виклик не з'явився без
 * застереження, а `npm` кликали через npmCommand (на Windows це npm.cmd).
 */

const tests = readdirSync(`${root}/tests`).filter((name) => name.endsWith('.test.ts'));
const scripts = readdirSync(`${root}/scripts`).filter((name) => name.endsWith('.mjs'));

describe('застереження для Windows', () => {
  it('кожна проба, що кличе bash, пропускається на win32', () => {
    const offenders = tests.filter((name) => {
      const source = readFileSync(`${root}/tests/${name}`, 'utf8');
      const callsBash = /execFileSync\('bash'/.test(source) || /#!\/usr\/bin\/env bash/.test(source);
      return callsBash && !/skipIf\(process\.platform === 'win32'\)/.test(source);
    });
    expect(offenders).toEqual([]);
  });

  it('Chromium шукають через спільний chromium.mjs, а не своєю копією списку', () => {
    const offenders = scripts.filter(
      (name) =>
        name !== 'chromium.mjs' &&
        /'\/usr\/bin\/google-chrome'/.test(readFileSync(`${root}/scripts/${name}`, 'utf8')),
    );
    expect(offenders).toEqual([]);
  });

  it('спільний список кандидатів знає шляхи Windows', () => {
    const source = readFileSync(`${root}/scripts/chromium.mjs`, 'utf8');
    expect(source).toContain('chrome.exe');
    expect(source).toContain('msedge.exe');
  });

  it('жоден скрипт не тримає сталої теки /tmp', () => {
    const offenders = scripts.filter((name) =>
      /['"]\/tmp\//.test(readFileSync(`${root}/scripts/${name}`, 'utf8')),
    );
    expect(offenders).toEqual([]);
  });

  it('npm кличуть через npmCommand, а не голим рядком', () => {
    const offenders = scripts.filter((name) =>
      /execFileSync\('npm'/.test(readFileSync(`${root}/scripts/${name}`, 'utf8')),
    );
    expect(offenders).toEqual([]);
  });
});
