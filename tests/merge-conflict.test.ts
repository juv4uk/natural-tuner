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
