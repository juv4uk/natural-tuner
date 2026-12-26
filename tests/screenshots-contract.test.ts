/**
 * The screenshot script is also an acceptance check, so it needs a contract
 * that fails loudly if the checks are quietly removed.
 *
 * A script that generates pictures is a convenience. A script that generates
 * pictures and refuses to pass when the dial is wrong is evidence. This test
 * keeps the second property from eroding: it reads the script and requires the
 * checks the acceptance criteria depend on.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const source = readFileSync(resolve(process.cwd(), 'scripts/screenshots.mjs'), 'utf8');
const workflow = readFileSync(resolve(process.cwd(), '.github/workflows/ci.yml'), 'utf8');

describe('screenshot acceptance contract', () => {
  it('checks that the dial is a circle, not just that it exists', () => {
    expect(source).toContain('entry.square');
    expect(source).toContain('not a circle');
  });

  it('checks the marker count and the exact labels', () => {
    expect(source).toContain('entry.markers !== 12');
    expect(source).toContain('entry.labels');
  });

  it('expects all twelve chromatic pitch-class labels', () => {
    // The first semitone above C is 16/15 — a diatonic semitone, D♭. It was
    // labelled C♯ alongside 25/24, so the dial showed one name for two pitches.
    expect(source).toContain("['C', 'D♭', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B']");
  });

  it('checks for horizontal scrolling', () => {
    expect(source).toContain('entry.horizontalOverflow');
  });

  it('fails the process instead of only printing', () => {
    expect(source).toContain('process.exit(1)');
  });

  it('runs in CI, not only on a developer machine', () => {
    expect(workflow).toContain('npm run shots:verify');
  });

  it('knows where GitHub-hosted Chrome lives', () => {
    // ubuntu-latest has google-chrome; a hardcoded `chromium` path would make
    // the job fail on the one machine it most needs to run on. Список тепер
    // спільний для дванадцяти скриптів — scripts/chromium.mjs — і знає також
    // шляхи Windows, де працює власник.
    const chromium = readFileSync(resolve(process.cwd(), 'scripts/chromium.mjs'), 'utf8');
    expect(chromium).toContain('google-chrome');
    expect(chromium).toContain('chrome.exe');
  });
});

describe('multi-entry screenshot serving', () => {
  const script = readFileSync(resolve(process.cwd(), 'scripts/screenshots.mjs'), 'utf8');

  it('serves real shell assets instead of stripping them from the snapshot', () => {
    expect(script).toContain('createServer');
    expect(script).toContain("const DIST_ROOT = resolve('dist')");
    expect(script).not.toContain('inlineBundle()');
    expect(script).not.toContain('file://');
  });

  it('serves the built app over HTTP so every emitted Vite chunk shares one origin', () => {
    expect(script).toContain("createServer");
    expect(script).toContain("const DIST_ROOT = resolve('dist')");
    expect(script).toContain("page.goto(origin + '/index.html'");
    expect(script).not.toContain('inlineBundle()');
    expect(script).not.toContain('file://');
  });

  it('still fails on real page errors', () => {
    expect(script).toContain('entry.errors.length');
  });
});
