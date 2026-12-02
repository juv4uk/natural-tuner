import { describe, expect, it } from 'vitest';
import { buildProfile } from '../src/core/scale';
import { indianProfileDefinitions } from '../src/data/indian';
import { ragaProfiles } from '../src/data/ragas';
import { profileDefinitions } from '../src/data/profiles';
import {
  formatSwaraReadout,
  isSwaraProfile,
  registerName,
  swaraReadout,
  swaraRegister,
} from '../src/core/swara';

const yaman = buildProfile(ragaProfiles[0]!, 432);
const bhairav = buildProfile(ragaProfiles[1]!, 432);
const todi = buildProfile(ragaProfiles[2]!, 432);
const shruti = buildProfile(
  indianProfileDefinitions.find((definition) => definition.id === 'indian-22-shruti')!,
  432,
);
const western = buildProfile(profileDefinitions[0]!, 432);

/** Са профілю — його базова нота, відношення 1/1. */
const saOf = (profile: typeof yaman): number => profile.tonicFrequencyHz;

describe('регістри відносно Са', () => {
  it('нижче Са — мандра, від Са до Са′ — мадгʼя, вище — тара', () => {
    const sa = 261.63;
    expect(swaraRegister(sa * 0.99, sa)).toBe('mandra');
    expect(swaraRegister(sa, sa)).toBe('madhya');
    expect(swaraRegister(sa * 1.5, sa)).toBe('madhya');
    expect(swaraRegister(sa * 2, sa)).toBe('tara');
    expect(swaraRegister(sa * 2.01, sa)).toBe('tara');
  });

  it('називає регістри по-українськи', () => {
    expect(registerName('mandra')).toBe('мандра');
    expect(registerName('madhya')).toBe('мадгʼя');
    expect(registerName('tara')).toBe('тара');
  });

  it('відмовляє на безглуздих частотах', () => {
    expect(() => swaraRegister(0, 261)).toThrow(RangeError);
    expect(() => swaraRegister(261, -1)).toThrow(RangeError);
  });
});

describe('які профілі мають свара-назви', () => {
  it('індійські — так, західні — ні', () => {
    expect(isSwaraProfile(yaman)).toBe(true);
    expect(isSwaraProfile(bhairav)).toBe(true);
    expect(isSwaraProfile(todi)).toBe(true);
    expect(isSwaraProfile(shruti)).toBe(true);
    expect(isSwaraProfile(western)).toBe(false);
  });

  it('для західного профілю свара-відлік не вигадується', () => {
    expect(swaraReadout(western, 261.63, 261.63)).toBeNull();
  });
});

describe('свара-відлік на раґах', () => {
  it('рівно Са — це Sa у мадгʼї з нулем центів', () => {
    const readout = swaraReadout(yaman, saOf(yaman), saOf(yaman))!;
    expect(readout.swara).toBe('S');
    expect(readout.register).toBe('madhya');
    expect(readout.centsOff).toBeCloseTo(0, 6);
  });

  it('Са октавою нижче — це мандра, і свара та сама', () => {
    const readout = swaraReadout(yaman, saOf(yaman) / 2, saOf(yaman))!;
    expect(readout.swara).toBe('S');
    expect(readout.register).toBe('mandra');
    expect(readout.octaveFromSa).toBe(-1);
  });

  it('Са октавою вище — тара', () => {
    const readout = swaraReadout(yaman, saOf(yaman) * 2, saOf(yaman))!;
    expect(readout.swara).toBe("S'");
    expect(readout.register).toBe('tara');
  });

  it('знаходить tivra Ma і показує відхилення в центах', () => {
    const tivraMa = yaman.notes.find((note) => note.degree === 'M^')!;
    const measured = tivraMa.frequencyHz * Math.pow(2, 5 / 1200);
    const readout = swaraReadout(yaman, measured, saOf(yaman))!;
    expect(readout.swara).toBe('M^');
    expect(readout.centsOff).toBeCloseTo(5, 1);
  });

  it('комал Ре у Бгайраві відрізняється від шуддга Ре в Ямані', () => {
    const bhairavRe = bhairav.notes.find((note) => note.degree === 'r')!;
    const readout = swaraReadout(bhairav, bhairavRe.frequencyHz, saOf(bhairav))!;
    expect(readout.swara).toBe('r');
    // Та сама фізична нота в Ямані — шуддга Ре, бо там інший ступінь.
    const yamanRe = swaraReadout(yaman, bhairavRe.frequencyHz, saOf(yaman))!;
    expect(yamanRe.swara).toBe('R');
  });

  it('альтернативне прочитання не виграє за рівної відстані', () => {
    // У Бгайраві komal Dha подано двічі (8/5 і 128/81). Рівно посередині
    // мусить виграти основне, а не альтернативне.
    const primary = bhairav.notes.find((note) => note.degree === 'd' && !note.isAlternative)!;
    const readout = swaraReadout(bhairav, primary.frequencyHz, saOf(bhairav))!;
    expect(readout.swara).toBe('d');
    expect(readout.centsOff).toBeCloseTo(0, 6);
  });

  it('центи рахуються від позиції профілю, а Са визначає лише регістр', () => {
    // Це межа відповідальності функції, і її варто зафіксувати: `saHz` не
    // пересуває позиції профілю — його передають лише для назви регістру.
    // Пересування самої Са живе в `main.ts` (retuneProfileToBase), і змішувати
    // ці дві речі означало б рахувати відхилення від двох різних точок.
    const sa = saOf(yaman);
    const readout = swaraReadout(yaman, sa * 1.06, sa * 1.06)!;
    expect(readout.swara).toBe('S');
    expect(readout.centsOff).toBeCloseTo(100.9, 0);
  });

  it('Са визначає регістр: та сама нота — мадгʼя чи тара залежно від Са', () => {
    const sa = saOf(yaman);
    expect(swaraReadout(yaman, sa, sa)!.register).toBe('madhya');
    expect(swaraReadout(yaman, sa, sa * 1.5)!.register).toBe('mandra');
    expect(swaraReadout(yaman, sa * 1.5, sa * 0.75)!.register).toBe('tara');
  });

  it('працює на повному наборі 22 шруті', () => {
    const sa = saOf(shruti);
    for (const note of shruti.notes) {
      const readout = swaraReadout(shruti, note.frequencyHz, sa)!;
      expect(readout.swara, note.id).toBe(note.degree);
      expect(Math.abs(readout.centsOff), note.id).toBeLessThan(1);
    }
  });
});

describe('формат для показу', () => {
  it('пише свару, регістр і відхилення зі знаком', () => {
    const readout = swaraReadout(yaman, saOf(yaman), saOf(yaman))!;
    expect(formatSwaraReadout(readout)).toBe('Sa · мадгʼя · ±0 ¢');
  });

  it('використовує типографський мінус, а не дефіс', () => {
    const tivraMa = yaman.notes.find((note) => note.degree === 'M^')!;
    const readout = swaraReadout(yaman, tivraMa.frequencyHz * Math.pow(2, -7 / 1200), saOf(yaman))!;
    expect(formatSwaraReadout(readout)).toContain('−7 ¢');
    expect(formatSwaraReadout(readout)).not.toContain('-7');
  });
});
