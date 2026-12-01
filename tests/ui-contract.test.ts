import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('..', import.meta.url));

function read(relativePath: string): string {
  return readFileSync(`${root}/${relativePath}`, 'utf8');
}

describe('UI contract', () => {
  const html = read('index.html');
  const main = read('src/main.ts');

  const referenced = [...main.matchAll(/byId<[^>]*>\('([^']+)'\)/g)].map((match) => match[1]!);
  const declared = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]));

  it('finds every element that main.ts looks up', () => {
    expect(referenced.length).toBeGreaterThan(20);
    const missing = referenced.filter((id) => !declared.has(id));
    expect(missing).toEqual([]);
  });

  it('keeps the document language and microphone hint in place', () => {
    expect(html).toContain('<html lang="uk">');
    expect(html).toContain('localhost');
  });

  it('uses a full 360-degree octave dial instead of the linear cents meter', () => {
    expect(html).toContain('id="pitch-dial"');
    expect(html).toContain('id="dial-note-markers"');
    expect(html).toContain('id="dial-needle"');
    expect(html).not.toContain('class="meter-track"');
    expect(main).toContain('buildDialPositions(profile)');
    expect(main).toContain('frequencyToDialAngle(frequencyHz, dialReferenceC4Hz)');
  });
});
