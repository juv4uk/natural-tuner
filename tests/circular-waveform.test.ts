import { describe, expect, it } from 'vitest';
import {
  fillSyntheticFrame, extractPhaseLockedCycle, instantaneousFrequencyHz,
  normalizePeak, phaseCyclesAt, removeDcOffset, rootMeanSquare, syntheticSampleAt,
} from '../src/prototypes/circular-waveform-signals';

const RATE = 48_000;

describe('PCM circular waveform signal helpers', () => {
  it('integrates instantaneous frequency instead of multiplying f(t) by t', () => {
    const t = 0.37, dt = 1e-5;
    const derivative = (phaseCyclesAt(t + dt, 'vibratoSlow') - phaseCyclesAt(t - dt, 'vibratoSlow')) / (2 * dt);
    expect(derivative).toBeCloseTo(instantaneousFrequencyHz(t, 'vibratoSlow'), 2);
  });
  it('keeps phase continuous across adjacent generated frames', () => {
    const first = new Float32Array(512), second = new Float32Array(512), boundary = 0.25;
    fillSyntheticFrame(first, RATE, boundary, 'glide');
    fillSyntheticFrame(second, RATE, boundary + 512 / RATE, 'glide');
    expect(second[0]).toBeCloseTo(syntheticSampleAt(boundary + 1 / RATE, RATE, 'glide'), 5);
  });
  it('reports exact window metadata and fills a caller-owned buffer', () => {
    const buffer = new Float32Array(2048), info = fillSyntheticFrame(buffer, RATE, 1.2, 'steady');
    expect(info.sampleRateHz).toBe(RATE); expect(info.sampleCount).toBe(2048);
    expect(info.endTimeSeconds).toBe(1.2);
    expect(info.startTimeSeconds).toBeCloseTo(1.2 - 2047 / RATE, 8);
    expect(rootMeanSquare(buffer)).toBeGreaterThan(0.6);
  });
  it('produces a real pause after the configured voiced interval', () => {
    expect(syntheticSampleAt(2.5, RATE, 'pause')).not.toBe(0);
    expect(syntheticSampleAt(2.8, RATE, 'pause')).toBe(0);
    const frame = new Float32Array(512); fillSyntheticFrame(frame, RATE, 2.9, 'pause');
    expect(rootMeanSquare(frame)).toBe(0);
  });
  it('covers all canonical scenarios with finite samples', () => {
    for (const scenario of ['steady','plus5','drift','vibratoSlow','vibratoFast','glide','octave','pluck','pause','harmonics','noise']) {
      expect(Number.isFinite(syntheticSampleAt(0.123, RATE, scenario)), scenario).toBe(true);
    }
  });
  it('removes DC into a caller-owned buffer and reports the offset', () => {
    const input = Float32Array.from([0.9,1.1,0.9,1.1]), output = new Float32Array(input.length);
    expect(removeDcOffset(input, output)).toBeCloseTo(1, 6);
    expect(rootMeanSquare(output)).toBeCloseTo(0.1, 6);
  });
  it('supports in-place DC removal and rejects mismatched buffers', () => {
    const buffer = Float32Array.from([1.4,1.6,1.4,1.6]);
    expect(removeDcOffset(buffer, buffer)).toBeCloseTo(1.5, 6);
    expect(rootMeanSquare(buffer)).toBeCloseTo(0.1, 6);
    expect(() => removeDcOffset(buffer, new Float32Array(2))).toThrow(RangeError);
  });
  it('keeps raw RMS distinct from peak-normalized PCM', () => {
    const quiet = Float32Array.from([0,0.01,0,-0.01]), loud = Float32Array.from([0,0.5,0,-0.5]);
    const quietRaw = rootMeanSquare(quiet), loudRaw = rootMeanSquare(loud);
    normalizePeak(quiet, quiet); normalizePeak(loud, loud);
    expect(rootMeanSquare(quiet)).toBeCloseTo(rootMeanSquare(loud), 6);
    expect(quietRaw).toBeLessThan(loudRaw);
  });
  it('does not invent a waveform from silence or DC-only PCM', () => {
    const silence = new Float32Array(2048), dc = new Float32Array(2048).fill(0.4);
    const a = new Float32Array(2048), b = new Float32Array(2048);
    removeDcOffset(silence,a); removeDcOffset(dc,b);
    expect(rootMeanSquare(a)).toBe(0); expect(rootMeanSquare(b)).toBe(0);
  });
  it('extracts one cycle for the canonical phase-locked renderer without estimating pitch', () => {
    const samples = new Float32Array(2048); fillSyntheticFrame(samples,RATE,0.25,'steady');
    const cycle = extractPhaseLockedCycle(samples,RATE,440);
    expect(cycle).not.toBeNull(); expect(cycle).toHaveLength(256);
    expect(Math.max(...cycle!)).toBeGreaterThan(0.9); expect(Math.min(...cycle!)).toBeLessThan(-0.9);
  });
  it('fails closed when no cycle exists near the laboratory reference', () => {
    expect(extractPhaseLockedCycle(new Float32Array(2048),RATE,440)).toBeNull();
    expect(() => extractPhaseLockedCycle(new Float32Array(2048),0,440)).toThrow(RangeError);
  });
});