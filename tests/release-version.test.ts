import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * Версія мусить бути одна в усіх місцях, де її видно.
 *
 * Досі вона жила в п'яти файлах і розходилась мовчки: `package.json` каже одне,
 * шапка сторінки інше, Android-проєкт третє. Читач релізу не має звіряти це
 * вручну, тому нехай звіряє тест.
 */

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (path: string): string => readFileSync(`${root}/${path}`, 'utf8');

describe('версія в усіх місцях', () => {
  const packageJson = JSON.parse(read('package.json')) as { version: string };

  it('є семантичною версією', () => {
    expect(packageJson.version).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it('збігається в шапці сторінки та в підписі', () => {
    const html = read('index.html');
    expect(html).toContain(`prototype ${packageJson.version}`);
    expect(html).toContain(`Natural Tuner · ${packageJson.version}`);
  });

  it('збігається у README і не видає старий APK за поточну версію', () => {
    const readme = read('README.md');
    expect(readme).toContain('**Версія застосунку:** `' + packageJson.version + '`.');
    expect(readme).toContain('Natural Tuner 0.4.0 — debug APK');
    expect(readme).toContain('APK 0.5.0 ще не зібраний');
  });

  it('збігається в Android-проєкті', () => {
    const gradle = read('android/app/build.gradle');
    expect(gradle).toContain(`versionName "${packageJson.version}"`);
  });

  it('має розділ у CHANGELOG для поточної версії', () => {
    const changelog = read('CHANGELOG.md');
    expect(changelog).toContain(`## ${packageJson.version}`);
  });

  it('не згадує попередню версію як поточну в статусах', () => {
    expect(read('docs/COORDINATION.md')).toContain(`- Версія: \`${packageJson.version}\`.`);
    expect(read('docs/ROADMAP.md')).toContain(`Статус: \`${packageJson.version}\``);
  });
});
