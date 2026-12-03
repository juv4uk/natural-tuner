import { describe, expect, it } from 'vitest';
import {
  type WaveformPoint,
  radiusSpread,
  traceDistance,
  traceMotion,
} from '../src/proto/circular-waveform';

/** A closed circle of points, as a phase-locked view of a clean tone produces. */
function circle(count: number, radius = 0.5, phase = 0): WaveformPoint[] {
  return Array.from({ length: count }, (_, index) => {
    const angle = (index / count) * Math.PI * 2 + phase;
    return { x: radius * Math.cos(angle), y: radius * Math.sin(angle), amplitude: 0 };
  });
}

/** A loop with a wobble, as a harmonic-rich tone produces. */
function loop(count: number, radius = 0.5, wobble = 0.2): WaveformPoint[] {
  return Array.from({ length: count }, (_, index) => {
    const angle = (index / count) * Math.PI * 2;
    const r = radius * (1 + wobble * Math.sin(4 * angle));
    return { x: r * Math.cos(angle), y: r * Math.sin(angle), amplitude: 0 };
  });
}

describe('radius spread', () => {
  it('is near zero for a circle, which is what a clean tone traces', () => {
    expect(radiusSpread(circle(240))).toBeLessThan(0.01);
  });

  it('grows for a loop, which is what a harmonic-rich tone traces', () => {
    expect(radiusSpread(loop(240))).toBeGreaterThan(0.2);
  });

  it('is zero for an empty trace rather than NaN', () => {
    expect(radiusSpread([])).toBe(0);
  });
});

describe('trace motion, by index', () => {
  it('is zero for identical traces', () => {
    expect(traceMotion(circle(120), circle(120))).toBe(0);
  });

  it('reports a large value for the same curve traced from elsewhere', () => {
    const shifted = circle(120, 0.5, Math.PI / 3);
    expect(traceMotion(circle(120), shifted)).toBeGreaterThan(0.2);
  });

  it('is zero for empty traces rather than NaN', () => {
    expect(traceMotion([], [])).toBe(0);
  });
});

describe('trace distance, set-wise', () => {
  it('sees that a rotated circle is the same curve', () => {
    const shifted = circle(240, 0.5, Math.PI / 3);
    expect(traceDistance(circle(240), shifted)).toBeLessThan(0.03);
    // The index-wise measure calls the same change large, which is the whole point.
    expect(traceMotion(circle(240), shifted)).toBeGreaterThan(0.2);
  });

  it('sees a real change of shape', () => {
    expect(traceDistance(circle(240), loop(240))).toBeGreaterThan(0.03);
  });

  it('keeps the conclusion under subsampling', () => {
    const coarse = traceDistance(circle(240), loop(240), 8);
    expect(coarse).toBeGreaterThan(0.03);
  });

  it('is zero for identical and empty traces', () => {
    const points = circle(120);
    expect(traceDistance(points, points)).toBe(0);
    expect(traceDistance([], points)).toBe(0);
  });
});
