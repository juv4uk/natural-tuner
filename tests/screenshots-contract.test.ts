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
    expect(source).toContain("['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B']");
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
    // the job fail on the one machine it most needs to run on.
    expect(source).toContain('google-chrome');
  });
});

describe('built app screenshot server', () => {
  it('serves the production build over HTTP so split Vite chunks load normally', () => {
    expect(source).toContain("import { createServer } from 'node:http'");
    expect(source).toContain('function startDistServer()');
    expect(source).toContain("server.listen(0, '127.0.0.1'");
    expect(source).toContain('http://127.0.0.1:');
    expect(source).toContain("await page.goto(origin + '/',");
  });

  it('serves content types and prevents paths from escaping dist', () => {
    expect(source).toContain("'text/javascript; charset=utf-8'");
    expect(source).toContain("requestedPath.startsWith(distRoot + sep)");
    expect(source).toContain("response.writeHead(404)");
  });

  it('closes the local server and still fails on real page errors', () => {
    expect(source).toContain('server.close(');
    expect(source).toContain('entry.errors.length');
  });
});
