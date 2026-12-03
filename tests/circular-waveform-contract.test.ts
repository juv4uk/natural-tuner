import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * The prototype is the evidence for the comparison, so it must keep exercising
 * every signal the brief named and every representation it claims to compare.
 */
const html = readFileSync(resolve(process.cwd(), 'prototypes/circular-oscillogram.html'), 'utf8');

describe('circular oscillogram prototype', () => {
  it('offers all ten required test signals', () => {
    for (const value of ['sine', 'sharp5', 'drift', 'vibrato', 'glide', 'octave', 'attack', 'silence', 'rich', 'noise']) {
      expect(html, value).toContain(`value="${value}"`);
    }
  });

  it('offers all three representations', () => {
    for (const mode of ['polar', 'locked', 'portrait']) {
      expect(html, mode).toContain(`name="mode" value="${mode}"`);
    }
  });

  it('lets the polar waveform be compared with both windows', () => {
    // The whole point of the polar finding is that the window decides whether
    // the picture is readable, so the toggle must exist.
    expect(html).toContain('name="window" value="full"');
    expect(html).toContain('name="window" value="period"');
  });

  it('warns that shape is not pitch', () => {
    expect(html).toContain('тембр');
    expect(html).toContain('не означає фальшивої ноти');
  });

  it('renders on canvas, not one SVG node per point', () => {
    expect(html).toContain('<canvas');
    expect(html).toContain("getContext('2d')");
  });
});
