import { describe, expect, it } from 'vitest';
import { RadialPitchHistory } from '../src/core/radial-pitch-history';

describe('RadialPitchHistory', () => {
  it('renders an empty history without requiring an Array.prototype.at implementation', () => {
    const history = new RadialPitchHistory();

    const geometry = history.getGeometry(0, 440);

    expect(geometry.points).toEqual([]);
    expect(geometry.latestPoint).toBeNull();
    expect(geometry.breakCount).toBe(0);
  });

  it('maps the dial origin to twelve o’clock and preserves octave identity', () => {
    const history = new RadialPitchHistory();
    history.add(0, 440, 440);
    history.add(30, 880, 880);

    const geometry = history.getGeometry(30, 440);

    expect(geometry.points[0]!.angleDeg).toBeCloseTo(0, 8);
    expect(geometry.points[1]!.angleDeg).toBeCloseTo(0, 8);
    expect(geometry.points[0]!.octaveIndex).toBe(0);
    expect(geometry.points[1]!.octaveIndex).toBe(1);
    expect(geometry.breakCount).toBe(1);
    expect(geometry.latestPoint?.octaveIndex).toBe(1);
  });

  it('uses nearly the full radial span by default for a stable held note', () => {
    const history = new RadialPitchHistory();
    history.add(0, 440, 440);
    history.add(5_000, 440, 440);

    const geometry = history.getGeometry(5_000, 440);

    expect(geometry.points[0]!.radius).toBeCloseTo(76, 8);
    expect(geometry.points[1]!.radius).toBeCloseTo(131, 8);
    expect(geometry.points[0]!.angleDeg).toBeCloseTo(geometry.points[1]!.angleDeg, 8);
    expect(geometry.points[1]!.radius - geometry.points[0]!.radius).toBeGreaterThan(50);
  });

  it('moves older samples inward while the newest sample stays on the outer ring', () => {
    const history = new RadialPitchHistory({ innerRadius: 100, outerRadius: 130 });
    history.add(0, 440, 440);
    history.add(1_000, 440, 440);

    const geometry = history.getGeometry(4_000, 440);

    expect(geometry.points).toHaveLength(2);
    expect(geometry.points[0]!.radius).toBeCloseTo(106, 8);
    expect(geometry.points[1]!.radius).toBeCloseTo(112, 8);
    expect(geometry.points[0]!.radius).toBeLessThan(geometry.points[1]!.radius);
  });

  it('stores cents deviation against the target that was active at capture time', () => {
    const history = new RadialPitchHistory();
    history.add(0, 442, 440);

    const [sample] = history.getSamples();

    expect(sample?.centsDeviation).toBeCloseTo(1200 * Math.log2(442 / 440), 8);
    expect(sample?.targetFrequencyHz).toBe(440);
  });

  it('splits line segments into in-tune, near, and off-target paths', () => {
    const history = new RadialPitchHistory();
    history.add(0, 440, 440);
    history.add(30, 441, 440);
    history.add(60, 446, 440);
    history.add(90, 460, 440);

    const geometry = history.getGeometry(90, 440);

    expect(geometry.paths['in-tune']).toContain('M');
    expect(geometry.paths.near).toContain('M');
    expect(geometry.paths.off).toContain('M');
  });

  it('does not interpolate across signal gaps or octave changes', () => {
    const history = new RadialPitchHistory({ maxGapMs: 180 });
    history.add(0, 440, 440);
    history.add(30, 441, 440);
    history.add(400, 442, 440);
    history.add(430, 443, 440);
    history.add(460, 880, 880);

    const geometry = history.getGeometry(460, 440);

    expect(geometry.breakCount).toBe(2);
    expect(geometry.paths['in-tune'].match(/M/g)).toHaveLength(2);
  });

  it('drops points outside the five-second window', () => {
    const history = new RadialPitchHistory({ durationMs: 5_000 });
    history.add(0, 440, 440);
    history.add(1_000, 441, 440);

    const geometry = history.getGeometry(5_999, 440);

    expect(geometry.points).toHaveLength(1);
    expect(geometry.points[0]!.timeMs).toBe(1_000);
  });

  it('throttles excessive samples and caps the buffer', () => {
    const history = new RadialPitchHistory({ minSampleIntervalMs: 25, maxSamples: 3 });
    expect(history.add(0, 440, 440)).toBe(true);
    expect(history.add(10, 441, 440)).toBe(false);
    expect(history.add(30, 442, 440)).toBe(true);
    expect(history.add(60, 443, 440)).toBe(true);
    expect(history.add(90, 444, 440)).toBe(true);

    expect(history.sampleCount).toBe(3);
    expect(history.getSamples().map((sample) => sample.timeMs)).toEqual([30, 60, 90]);
  });

  it('rejects non-monotonic timestamps and filters invalid frequencies', () => {
    const history = new RadialPitchHistory();
    expect(history.add(0, 0, 440)).toBe(false);
    expect(history.add(30, 440, 440)).toBe(true);
    expect(() => history.add(29, 440, 440)).toThrow(/strictly increasing/u);
  });

  it('validates the radial geometry options', () => {
    expect(() => new RadialPitchHistory({ outerRadius: 100, innerRadius: 100 }))
      .toThrow(/radii/u);
    expect(() => new RadialPitchHistory({ nearCents: 10, inTuneCents: 12 }))
      .toThrow(/thresholds/u);
  });

  it('returns no SVG segments for a single sample', () => {
    const history = new RadialPitchHistory();
    history.add(0, 440, 440);

    const geometry = history.getGeometry(0, 440);

    expect(geometry.latestPoint).not.toBeNull();
    expect(geometry.paths['in-tune']).toBe('');
    expect(geometry.paths.near).toBe('');
    expect(geometry.paths.off).toBe('');
  });
});
