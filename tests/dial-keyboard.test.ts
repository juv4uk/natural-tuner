import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('..', import.meta.url));
const main = readFileSync(`${root}/src/main.ts`, 'utf8');

describe('Dial keyboard navigation', () => {
  it('keeps the dial to a single tab stop', () => {
    // Every marker used to be tabbable, so Tab had to be pressed once per degree.
    expect(main).not.toMatch(/marker\.setAttribute\('tabindex', '0'\)/);
    expect(main).toContain("marker.setAttribute('tabindex', '-1')");
    expect(main).toContain('function setRovingTabStop(');
  });

  it('puts the tab stop on the current target, not always on the first degree', () => {
    expect(main).toContain('function syncDialTabStop()');
    expect(main).toMatch(/syncDialTabStop\(\);/);
    expect(main).toMatch(/includes\(currentTarget\.id\)/);
  });

  it('moves focus with the arrow keys and wraps at the ends', () => {
    expect(main).toContain("event.key === 'ArrowRight'");
    expect(main).toContain("event.key === 'ArrowLeft'");
    // A dial is a circle: the last degree must lead back to the first.
    expect(main).toMatch(/% markers\.length/);
  });

  it('jumps to the ends with Home and End', () => {
    expect(main).toContain("event.key === 'Home'");
    expect(main).toContain("event.key === 'End'");
    expect(main).toContain('function focusDialEdge(');
  });

  it('still activates with Enter and Space', () => {
    expect(main).toContain("event.key === 'Enter'");
    expect(main).toContain("event.key === ' '");
  });

  it('rebuilds the tab stop whenever the dial is rebuilt', () => {
    const renderDial = main.slice(main.indexOf('function renderDial'), main.indexOf('function syncDialTabStop'));
    expect(renderDial).toContain('syncDialTabStop();');
  });
});
