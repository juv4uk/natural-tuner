import { describe, expect, it } from 'vitest';
import { buildTraceChart, segmentPath } from '../src/core/trace-chart';
import { analyzeOrnamentTrace } from '../src/core/ornament';
import type { PitchTracePoint } from '../src/core/ornament';

/** A rising glide from 200 Hz to 300 Hz over one second, sampled every 20 ms. */
function risingTrace(): PitchTracePoint[] {
  const points: PitchTracePoint[] = [];
  for (let index = 0; index <= 50; index += 1) {
    const t = index * 20;
    points.push({ timeMs: t, frequencyHz: 200 * 2 ** ((t / 1000) * Math.log2(300 / 200)) });
  }
  return points;
}

describe('Trace chart geometry', () => {
  it('returns an empty chart instead of throwing on no points', () => {
    const chart = buildTraceChart([], [], 400, 200);
    expect(chart.segments).toEqual([]);
    expect(chart.bounds.durationMs).toBe(0);
  });

  it('puts time on x and cents on y, so intervals look like intervals', () => {
    const chart = buildTraceChart(risingTrace(), [], 400, 200);
    const points = chart.segments[0]!.points;
    expect(points[0]!.x).toBeCloseTo(0, 6);
    expect(points[points.length - 1]!.x).toBeCloseTo(400, 6);
    // Rising pitch means smaller y: SVG grows downwards.
    expect(points[points.length - 1]!.y).toBeLessThan(points[0]!.y);
  });

  it('measures height in cents from the first point', () => {
    const chart = buildTraceChart(risingTrace(), [], 400, 200);
    // 200 Hz to 300 Hz is 701.955 cents.
    expect(chart.bounds.maxCents - chart.bounds.minCents).toBeCloseTo(701.96, 1);
  });

  it('maps the real asymmetric P05/P95 offsets instead of centering half the spread', () => {
    const points: PitchTracePoint[] = [
      { timeMs: 0, frequencyHz: 440 * 2 ** (-20 / 1_200) },
      { timeMs: 500, frequencyHz: 440 },
      { timeMs: 1_000, frequencyHz: 440 * 2 ** (30 / 1_200) },
    ];
    const note = {
      kind: 'constant-pitch-note' as const,
      segmentIndex: 0,
      startTimeMs: 100,
      endTimeMs: 900,
      durationMs: 800,
      medianFrequencyHz: 440,
      pitchSpreadCents: 18,
      pitchP05OffsetCents: -5,
      pitchP95OffsetCents: 13,
      sampleCount: 80,
    };

    const chart = buildTraceChart(points, [], 400, 200, {
      constantPitchNotes: [note],
    });
    const band = chart.constantPitchBands[0]!;

    expect(band.pitchP05OffsetCents).toBe(-5);
    expect(band.pitchP95OffsetCents).toBe(13);
    // Relative to the first sample the bounds are 15¢ and 33¢, not
    // the symmetric approximation 16¢ and 34¢.
    expect(band.y).toBeCloseTo(67, 6);
    expect(band.height).toBeCloseTo(74, 6);
  });

  it('gives a flat trace a visible band instead of a line on the edge', () => {
    const flat = Array.from({ length: 20 }, (_, index) => ({
      timeMs: index * 20,
      frequencyHz: 220,
    }));
    const chart = buildTraceChart(flat, [], 400, 200);
    expect(chart.bounds.maxCents - chart.bounds.minCents).toBeGreaterThan(0);
  });

  it('draws each phase as its own segment', () => {
    const points = risingTrace();
    const analysis = analyzeOrnamentTrace(points);
    const chart = buildTraceChart(points, analysis.phases, 400, 200);
    expect(chart.segments.length).toBe(analysis.phases.length);
  });

  it('keeps a gap separate instead of drawing a line through it', () => {
    // Two bursts of pitch with a long silence between them. A line across the
    // silence would claim knowledge nobody has.
    const withGap: PitchTracePoint[] = [
      ...Array.from({ length: 20 }, (_, index) => ({ timeMs: index * 20, frequencyHz: 220 })),
      ...Array.from({ length: 20 }, (_, index) => ({ timeMs: 2000 + index * 20, frequencyHz: 240 })),
    ];
    const analysis = analyzeOrnamentTrace(withGap);
    expect(analysis.gapCount).toBeGreaterThan(0);
    const chart = buildTraceChart(withGap, analysis.phases, 400, 200);
    const gapSegments = chart.segments.filter((segment) => segment.kind === 'gap');
    expect(gapSegments.length).toBeGreaterThan(0);
  });

  it('draws a grid at half-semitone steps', () => {
    const chart = buildTraceChart(risingTrace(), [], 400, 200);
    expect(chart.gridLines.length).toBeGreaterThan(10);
    for (const line of chart.gridLines) {
      expect(line.cents % 50).toBe(0);
      expect(line.y).toBeGreaterThanOrEqual(-0.001);
      expect(line.y).toBeLessThanOrEqual(200.001);
    }
  });

  it('serialises a polyline to an SVG path', () => {
    expect(segmentPath([{ x: 0, y: 10 }, { x: 5, y: 20 }])).toBe('M0.0,10.0 L5.0,20.0');
    expect(segmentPath([])).toBe('');
  });

  it('refuses nonsense dimensions rather than producing a broken viewBox', () => {
    expect(() => buildTraceChart(risingTrace(), [], 0, 200)).toThrow(RangeError);
    expect(() => buildTraceChart(risingTrace(), [], 400, -1)).toThrow(RangeError);
  });
});
