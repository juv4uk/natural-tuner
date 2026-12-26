import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, chmodSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/**
 * The guard must never answer "the topic is free" when it could not look.
 *
 * It exists to stop work being repeated, and its worst failure is the confident empty
 * answer after a failed API call: it tells you to start something that may already be
 * finished. That happened: a 503 from GitHub was reported as "нічого".
 */

const SCRIPT = 'scripts/check-already-done.sh';

function run(term: string, path?: string): { code: number; output: string } {
  try {
    const output = execFileSync('bash', [SCRIPT, term], {
      encoding: 'utf8',
      env: { ...process.env, ...(path ? { PATH: `${path}:${process.env.PATH}` } : {}) },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { code: 0, output };
  } catch (error) {
    const failure = error as { status?: number; stdout?: string; stderr?: string };
    return { code: failure.status ?? -1, output: `${failure.stdout ?? ''}${failure.stderr ?? ''}` };
  }
}

/**
 * A fake `git` that makes the checked branch explicit and independent of CI checkout refs.
 */
function fakeGit(dir: string, hasOriginMain = true): void {
  const file = join(dir, 'git');
  const exitForMain = hasOriginMain ? '0' : '1';
  const source = [
    '#!/usr/bin/env bash',
    'if [ "$1" = "rev-parse" ] && [ "$4" = "origin/main" ]; then exit ' + exitForMain + '; fi',
    'if [ "$1" = "log" ] && [ "$4" = "origin/main" ]; then exit ' + exitForMain + '; fi',
    'exit 1',
    ''
  ].join('\n');
  writeFileSync(file, source);
  chmodSync(file, 0o755);
}

/** A `gh` outage, while `git origin/main` remains available. */
function brokenGh(): string {
  const dir = mkdtempSync(join(tmpdir(), 'broken-gh-'));
  const file = join(dir, 'gh');
  writeFileSync(file, '#!/usr/bin/env bash\necho "HTTP 503" >&2\nexit 1\n');
  chmodSync(file, 0o755);
  fakeGit(dir);
  return dir;
}

/** A healthy `gh` with empty results and a deterministic empty origin/main log. */
function emptyGh(): string {
  const dir = mkdtempSync(join(tmpdir(), 'empty-gh-'));
  const file = join(dir, 'gh');
  writeFileSync(file, '#!/usr/bin/env bash\necho "[]"\n');
  chmodSync(file, 0o755);
  fakeGit(dir);
  return dir;
}

function missingMainGh(): string {
  const dir = emptyGh();
  fakeGit(dir, false);
  return dir;
}

// Проба кличе bash і підставні git/gh, написані як сценарії bash: на Windows
// їх немає, тож вона падала б через саму себе. Пропускаємо з причини.
describe.skipIf(process.platform === 'win32')('check-already-done', () => {
  it('says the topic is free only when every source answered', () => {
    const result = run('цієїтемиточнонемає12345', emptyGh());
    expect(result.output).toContain('схоже, тема вільна');
    expect(result.code).toBe(0);
  });

  it('refuses to say the topic is free when a source could not be queried', () => {
    const result = run('цієїтемиточнонемає12345', brokenGh());
    // The conclusion sentence must be absent; the warning text may quote the phrase.
    expect(result.output).not.toContain('схоже, тема вільна');
    expect(result.output).toContain('не вдалося перевірити');
    expect(result.code).toBe(3);
  });

  it('names which source failed, so the reader knows what to redo', () => {
    const result = run('цієїтемиточнонемає12345', brokenGh());
    expect(result.output).toContain('відкриті PR');
    expect(result.output).toContain('відкриті задачі');
  });

  it('refuses to say a topic is free when origin/main is unavailable', () => {
    // HEAD may be the PR itself. Inspecting it as a fallback would check the wrong branch.
    const result = run('цієїтемиточнонемає12345', missingMainGh());
    expect(result.output).toContain('origin/main недоступний');
    expect(result.output).not.toContain('схоже, тема вільна');
    expect(result.code).toBe(3);
  });

  it('still reports what it did find when another source failed', () => {
    // "осцилограма" appears in the repository's own documents.
    const result = run('осцилограма', brokenGh());
    expect(result.code).toBe(3);
    expect(result.output).toMatch(/CIRCULAR_WAVEFORM_RESEARCH|VISUAL_MODES_COMPARISON/);
  });
});
