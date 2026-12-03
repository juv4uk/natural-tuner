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
 * A `gh` that always fails, standing in for an API outage or a blocked network.
 */
function brokenGh(): string {
  const dir = mkdtempSync(join(tmpdir(), 'broken-gh-'));
  const file = join(dir, 'gh');
  writeFileSync(file, '#!/usr/bin/env bash\necho "HTTP 503" >&2\nexit 1\n');
  chmodSync(file, 0o755);
  return dir;
}

/**
 * A `gh` that answers, with nothing. Without this the "clean topic" case would depend on
 * whether CI happens to have an authenticated gh — and it does not, which is how this
 * test failed the first time it ran on a runner instead of here.
 */
function emptyGh(): string {
  const dir = mkdtempSync(join(tmpdir(), 'empty-gh-'));
  const file = join(dir, 'gh');
  writeFileSync(file, '#!/usr/bin/env bash\necho "[]"\n');
  chmodSync(file, 0o755);
  return dir;
}

describe('check-already-done', () => {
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

  it('falls back to another branch when origin/main is absent, as in a fresh CI clone', () => {
    // A shallow checkout has no `origin/main`. Declaring the source unavailable there
    // would make the guard useless exactly where it runs on every pull request.
    const result = run('цієїтемиточнонемає12345', emptyGh());
    expect(result.output).not.toContain('немає жодної гілки');
    expect(result.code).toBe(0);
  });

  it('still reports what it did find when another source failed', () => {
    // "осцилограма" appears in the repository's own documents.
    const result = run('осцилограма', brokenGh());
    expect(result.code).toBe(3);
    expect(result.output).toMatch(/CIRCULAR_WAVEFORM_RESEARCH|VISUAL_MODES_COMPARISON/);
  });
});
