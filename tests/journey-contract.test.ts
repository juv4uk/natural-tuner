import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * The journey smoke is the only test that exercises microphone → detector →
 * recorder → analyser → chart in one run. Its value is that it fails when any
 * link breaks, so its assertions must not be softened into "something rendered".
 */
const script = readFileSync(resolve(process.cwd(), 'scripts/journey-smoke.mjs'), 'utf8');
const workflow = readFileSync(resolve(process.cwd(), '.github/workflows/ci.yml'), 'utf8');

describe('journey smoke contract', () => {
  it('feeds synthetic audio instead of asking for a microphone', () => {
    expect(script).toContain('--use-fake-device-for-media-stream');
    expect(script).toContain('--use-file-for-fake-audio-capture');
  });

  it('generates the phrase rather than committing a recording', () => {
    expect(script).toContain('function writeMeend');
    expect(script).toContain('writeFile(WAV, writeMeend');
  });

  it('requires a glide, not merely a chart', () => {
    // The whole point: a steady note would produce holds only, and a chart of
    // holds would prove nothing about meend.
    expect(script).toContain('result.glides > 0');
  });

  it('fails the process, so CI notices', () => {
    expect(script).toContain('process.exit(1)');
  });

  it('runs in CI', () => {
    expect(workflow).toContain('npm run journey:smoke');
  });
});
