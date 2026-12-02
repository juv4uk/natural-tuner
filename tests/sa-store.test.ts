import { describe, expect, it } from 'vitest';
import { parseSaSetting, serializeSaSetting, type StoredSaSetting } from '../src/core/sa-store';

const setting: StoredSaSetting = {
  frequencyHz: 261.625,
  source: 'measured',
  savedAt: '2026-12-02T20:00:00.000Z',
};

describe('persisted Sa setting', () => {
  it('round-trips a measured Sa without rounding its frequency', () => {
    expect(parseSaSetting(serializeSaSetting(setting))).toEqual(setting);
  });

  it('round-trips a manually entered Sa with its provenance', () => {
    const manual = { ...setting, frequencyHz: 259.2, source: 'manual' as const };
    expect(parseSaSetting(serializeSaSetting(manual))).toEqual(manual);
  });

  it('rejects zero, negative and non-finite Sa', () => {
    for (const frequencyHz of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => serializeSaSetting({ ...setting, frequencyHz })).toThrow();
    }
  });

  it('rejects an unknown source instead of silently relabelling it', () => {
    expect(() => parseSaSetting(JSON.stringify({
      format: 'natural-tuner-sa', version: 1, ...setting, source: 'guessed',
    }))).toThrow(/source/i);
  });

  it('rejects unsupported schema versions and extra fields', () => {
    expect(() => parseSaSetting(JSON.stringify({
      format: 'natural-tuner-sa', version: 2, ...setting,
    }))).toThrow(/version/i);
    expect(() => parseSaSetting(JSON.stringify({
      format: 'natural-tuner-sa', version: 1, ...setting, unrelated: true,
    }))).toThrow(/unsupported/i);
  });

  it('rejects malformed JSON and invalid timestamps', () => {
    expect(() => parseSaSetting('{')).toThrow(/invalid Sa setting JSON/i);
    expect(() => serializeSaSetting({ ...setting, savedAt: 'not-a-date' })).toThrow(/savedAt/i);
  });
});
