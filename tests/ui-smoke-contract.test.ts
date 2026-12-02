/**
 * The smoke test is the only thing that loads `src/main.ts`, so its coverage is
 * load-bearing. This keeps it from being quietly reduced to a screenshot script.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const smoke = readFileSync(resolve(process.cwd(), 'scripts/ui-smoke.mjs'), 'utf8');
const workflow = readFileSync(resolve(process.cwd(), '.github/workflows/ci.yml'), 'utf8');

describe('UI smoke contract', () => {
  it('fails on page errors, which is what a broken bundle produces', () => {
    expect(smoke).toContain('errors.length === 0');
    expect(smoke).toContain('process.exit(1)');
  });

  it('exercises every raga profile, not just the first', () => {
    expect(smoke).toContain('for (const raga of ragas)');
  });

  it('checks that Sa moves pitches without moving ratios', () => {
    // The defining property of the Indian mode; a regression here would be
    // invisible in unit tests that never touch the DOM.
    expect(smoke).toContain('changed the interval ratio');
  });

  it('checks that a Western profile hides the Sa field', () => {
    expect(smoke).toContain('still visible on a Western profile');
  });

  it('runs in CI, because a guard nobody runs is not a guard', () => {
    expect(workflow).toContain('npm run ui:smoke');
  });
});
