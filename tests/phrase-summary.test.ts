import { describe, expect, it } from 'vitest';
import { summarizePhrase } from '../src/core/phrase-summary';
import { analyzePitchContourComponents } from '../src/core/pitch-contour-components';
import type { PitchTracePoint } from '../src/core/ornament';

/** A held note, a rise, and a held note again — the shape of a short phrase. */
function phrase(): PitchTracePoint[] {
  const points: PitchTracePoint[] = [];
  for (let index = 0; index < 60; index += 1) points.push({ timeMs: index * 20, frequencyHz: 220 });
  for (let index = 0; index < 10; index += 1) {
    points.push({ timeMs: (60 + index) * 20, frequencyHz: 220 * 2 ** ((index / 9) * (700 / 1200)) });
  }
  for (let index = 0; index < 60; index += 1) {
    points.push({ timeMs: (70 + index) * 20, frequencyHz: 330 });
  }
  return points;
}

describe('Phrase summary', () => {
  it('describes the notes and their spread, not just their count', () => {
    const summary = summarizePhrase(analyzePitchContourComponents(phrase()));
    expect(summary.notes.length).toBeGreaterThan(0);
    for (const note of summary.notes) {
      expect(note.frequency).toMatch(/Гц$/);
      expect(note.duration).toMatch(/с$/);
      expect(note.spread).toMatch(/¢$/);
    }
  });

  it('orders notes by when they happened', () => {
    const components = analyzePitchContourComponents(phrase());
    const summary = summarizePhrase(components);
    const times = [...components.constantPitchNotes]
      .sort((a, b) => a.startTimeMs - b.startTimeMs)
      .map((note) => note.medianFrequencyHz);
    expect(summary.notes.map((note) => note.frequency)).toEqual(
      times.map((frequency) => `${frequency.toFixed(1)} Гц`),
    );
  });

  it('names a turning point by its direction', () => {
    const summary = summarizePhrase(analyzePitchContourComponents(phrase()));
    for (const turning of summary.turnings) {
      expect(['поворот угору', 'поворот униз']).toContain(turning.label);
    }
  });

  it('says plainly when there were no held notes instead of showing an empty table', () => {
    const glide: PitchTracePoint[] = Array.from({ length: 60 }, (_, index) => ({
      timeMs: index * 20,
      frequencyHz: 200 * 2 ** (index / 60),
    }));
    const summary = summarizePhrase(analyzePitchContourComponents(glide));
    expect(summary.sentence).toContain('Сталих нот не знайдено');
  });

  it('builds a sentence a person can read out loud', () => {
    const summary = summarizePhrase(analyzePitchContourComponents(phrase()));
    expect(summary.sentence).toContain('Сталих нот:');
    expect(summary.sentence).toMatch(/найдовша \d+\.\d\d с/);
  });

  it('handles an empty analysis without pretending there was music', () => {
    const summary = summarizePhrase({
      sampleCount: 0,
      segmentCount: 0,
      constantPitchNotes: [],
      stationaryPoints: [],
      gaps: [],
    });
    expect(summary.notes).toEqual([]);
    expect(summary.turnings).toEqual([]);
    expect(summary.sentence).toContain('Сталих нот не знайдено');
  });
  it('selects the longest hold numerically when durations cross ten seconds', () => {
    const note = (startTimeMs: number, durationMs: number) => ({
      kind: 'constant-pitch-note' as const,
      segmentIndex: 0,
      startTimeMs,
      endTimeMs: startTimeMs + durationMs,
      durationMs,
      medianFrequencyHz: 220,
      pitchSpreadCents: 4,
      sampleCount: Math.max(4, Math.floor(durationMs / 20)),
    });
    const summary = summarizePhrase({
      sampleCount: 2,
      segmentCount: 1,
      constantPitchNotes: [note(0, 9_500), note(9_600, 11_000)],
      stationaryPoints: [],
      gaps: [],
    });
    expect(summary.sentence).toContain('найдовша 11.00 с');
  });

});
