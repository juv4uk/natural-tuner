import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Script } from 'node:vm';
import { describe, expect, it } from 'vitest';

const html = readFileSync(resolve(process.cwd(), 'experiments/visualization-ux/index.html'), 'utf8');
const script = html.match(/<script>\\s*([\\s\\S]*?)<\\/script>/u)?.[1] ?? '';

describe('visualization mobile UX prototype', () => {
  it('contains three independent modes and a mobile-native selector', () => {
    expect(html).toContain('data-mode="history"');
    expect(html).toContain('data-mode="wave"');
    expect(html).toContain('data-mode="hold"');
    expect(html).toContain('id="mode-select"');
    expect(html).toContain('role="tablist"');
    expect(html).toContain('role="tabpanel"');
  });

  it('parses its standalone browser script', () => {
    expect(script.length).toBeGreaterThan(2_000);
    expect(() => new Script(script)).not.toThrow();
  });

  it('declares narrow-screen layout and a 320 CSS pixel minimum', () => {
    expect(html).toContain('min-width: 320px');
    expect(html).toContain('@media (max-width: 760px)');
    expect(html).toContain('@media (max-width: 560px)');
    expect(html).toContain('@media (max-width: 360px)');
    expect(html).toContain('@media (orientation: landscape) and (max-height: 520px)');
  });

  it('bounds canvas allocation and render frequency', () => {
    expect(script).toContain('const maxPixels = 900000');
    expect(script).toContain('Math.min(requested, mobileLimit)');
    expect(script).toContain('Math.min(180');
    expect(script).toContain('Math.min(480');
    expect(script).toContain('requestAnimationFrame(loop)');
  });

  it('stops background animation and honours reduced-motion settings', () => {
    expect(html).toContain('prefers-reduced-motion: reduce');
    expect(script).toContain('prefers-reduced-motion');
    expect(script).toContain('visibilitychange');
    expect(script).toContain('cancelAnimationFrame');
    expect(script).toContain('motion-toggle');
  });

  it('does not use colour as the only legend cue or stream every frame to assistive technology', () => {
    expect(html).toContain('Стабільно · суцільна');
    expect(html).toContain('Відхилення · штрихова');
    expect(html).toContain('Розрив · крапкова');
    expect(html).toContain('aria-hidden="true"></canvas>');
    expect(html).toContain('id="announcer" role="status" aria-live="polite"');
    expect(html).not.toMatch(/<canvas[^>]*aria-live=/u);
  });

  it('provides keyboard navigation and touch-sized controls', () => {
    expect(script).toContain('ArrowRight');
    expect(script).toContain('ArrowLeft');
    expect(script).toContain('event.key === "Home"');
    expect(script).toContain('event.key === "End"');
    expect(html).toContain('--target: 44px');
  });
});
