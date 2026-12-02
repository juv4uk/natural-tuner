import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const executableSources = [
  'index.html',
  'src/main.ts',
  'src/audio/tone.ts',
  'src/core/scale.ts',
  'src/data/profiles.ts',
];

describe('repository source integrity', () => {
  it('does not contain unresolved Git merge-conflict markers in executable sources', () => {
    for (const relativePath of executableSources) {
      const source = readFileSync(resolve(process.cwd(), relativePath), 'utf8');
      expect(source, relativePath).not.toMatch(/^(?:<<<<<<< |=======|>>>>>>> )/m);
    }
  });
});

describe('independent Hindustani Sa paths', () => {
  const main = readFileSync(resolve(process.cwd(), 'src/main.ts'), 'utf8');

  it('keeps manual Sa separate from the A4 reference path', () => {
    expect(main).toContain('let manualSaHz: number | null = null');
    expect(main).toContain('function saOptions()');
    expect(main).toContain('buildProfiles(referenceHz, saOptions())');
    expect(main).toContain('function applyManualSa(');
    expect(main).toContain('function refreshProfiles()');
    expect(main).toContain('function applyReference(');
  });

  it('retains measured Sa capture as an explicit second path', () => {
    expect(main).toContain('let capturedSaHz: number | null = null');
    expect(main).toContain('retuneProfileToBase(profile, capturedSaHz!)');
    expect(main).toContain("captureSaButton.addEventListener('click'");
    expect(main).toContain('function stopTones()');
  });
});
