import { describe, expect, it } from 'vitest';
import {
  REGISTER_HOLD_MS,
  classifyRegisterAttempt,
  summariseRegisterSweep,
} from '../src/core/register-sweep';
import { registerBreakHz } from '../src/core/register-break';
import type { TuningProfile } from '../src/core/scale';

const profile: TuningProfile = {
  id: 'test',
  name: 'Тест',
  tonicLabel: 'Sa',
  notes: [
    { id: 'sa', label: 'Sa', ratio: { numerator: 1, denominator: 1 }, frequencyHz: 154 },
    { id: 're', label: 'Re', ratio: { numerator: 9, denominator: 8 }, frequencyHz: 173.25 },
    { id: 'ga', label: 'Ga', ratio: { numerator: 5, denominator: 4 }, frequencyHz: 192.5 },
    { id: 'pa', label: 'Pa', ratio: { numerator: 3, denominator: 2 }, frequencyHz: 231 },
  ],
} as unknown as TuningProfile;

describe('Register sweep', () => {
  it('calls a held twelfth sustained', () => {
    const target = registerBreakHz(154);
    expect(classifyRegisterAttempt(154, target, REGISTER_HOLD_MS)).toBe('sustained');
    // A little sharp or flat is still the twelfth: players are not machines.
    expect(classifyRegisterAttempt(154, target * 2 ** (30 / 1200), 400)).toBe('sustained');
  });

  it('calls a drop back to the fundamental what it is', () => {
    // The classic "grunt": the note falls back to the first register.
    expect(classifyRegisterAttempt(154, 155, 600)).toBe('fell-back');
  });

  it('calls a note that never settles between', () => {
    const target = registerBreakHz(154);
    expect(classifyRegisterAttempt(154, target * 2 ** (120 / 1200), 600)).toBe('between');
  });

  it('does not call a brief flash of the twelfth a success', () => {
    const target = registerBreakHz(154);
    expect(classifyRegisterAttempt(154, target, 100)).toBe('between');
  });

  it('treats a missing observation as not attempted, not as a failure', () => {
    const sweep = summariseRegisterSweep(profile, []);
    expect(sweep.degrees.every((degree) => degree.verdict === 'not-attempted')).toBe(true);
    expect(sweep.conclusive).toBe(false);
    expect(sweep.sentence).toContain('Замало для висновку');
  });

  it('refuses to conclude from a couple of lucky notes', () => {
    const sweep = summariseRegisterSweep(profile, [
      { degreeId: 'sa', reachedHz: registerBreakHz(154), holdMs: 500 },
    ]);
    expect(sweep.conclusive).toBe(false);
    expect(sweep.sentence).toContain('Замало для висновку');
  });

  it('says a vent is unnecessary when every attempted degree holds', () => {
    const sweep = summariseRegisterSweep(
      profile,
      profile.notes.map((note) => ({
        degreeId: note.id,
        reachedHz: registerBreakHz(note.frequencyHz),
        holdMs: 500,
      })),
    );
    expect(sweep.conclusive).toBe(true);
    expect(sweep.sustainedCount).toBe(profile.notes.length);
    expect(sweep.sentence).toContain('Вентиль не потрібен');
  });

  it('points at one vent, not two, when some degrees fail', () => {
    const sweep = summariseRegisterSweep(profile, [
      { degreeId: 'sa', reachedHz: registerBreakHz(154), holdMs: 500 },
      { degreeId: 're', reachedHz: registerBreakHz(173.25), holdMs: 500 },
      { degreeId: 'ga', reachedHz: 193, holdMs: 500 },   // fell back
      { degreeId: 'pa', reachedHz: 232, holdMs: 500 },   // fell back
    ]);
    expect(sweep.sustainedCount).toBe(2);
    expect(sweep.sentence).toContain('один малий вентиль, а не два отвори');
  });

  it('reports how far the reached note was from the twelfth', () => {
    const sweep = summariseRegisterSweep(profile, [
      { degreeId: 'sa', reachedHz: registerBreakHz(154) * 2 ** (20 / 1200), holdMs: 500 },
    ]);
    const sa = sweep.degrees.find((degree) => degree.degreeId === 'sa')!;
    expect(sa.centsOffTarget).toBeCloseTo(20, 0);
  });
});
