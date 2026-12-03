import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  effectiveLengthFromFundamental,
  firstOpenHolePositions,
  fundamentalFromEffectiveLength,
  openEndCorrection,
  speedOfSound,
} from '../src/core/bore';

const root = fileURLToPath(new URL('..', import.meta.url));
const doc = readFileSync(`${root}/docs/THUMB_HOLES.md`, 'utf8');

/**
 * Числа в документі — підстава для рішення «свердлити чи ні». Тому вони
 * перевіряються тим самим модулем, яким рахує застосунок, а не залишаються
 * текстом, який ніхто не перерахує.
 */
describe('Thumb hole numbers', () => {
  const speed = speedOfSound(20);
  const radius = 0.0125;

  it('reproduces the closed-tube fundamental for the owner’s instrument', () => {
    // The document quotes the effective length, so the correction is part of it.
    const correction = openEndCorrection(radius);
    expect(fundamentalFromEffectiveLength(0.55 + correction, speed)).toBeCloseTo(153.9, 0);
    expect(fundamentalFromEffectiveLength(0.483 + correction, speed)).toBeCloseTo(174.9, 0);
  });

  it('puts the twelfth vent a third of the way from the mouthpiece', () => {
    const effective = effectiveLengthFromFundamental(153.9, speed);
    const ventMm = (effective / 3) * 1000;
    expect(ventMm).toBeGreaterThan(180);
    expect(ventMm).toBeLessThan(190);
  });

  it('places the tone hole with the project formula, not the naive one', () => {
    // The naive x = L_eff/r assumes an infinitely large hole and is wrong by a
    // factor of three here: it would cost 81 cents if drilled.
    const [semitone] = firstOpenHolePositions({
      fundamentalHz: 153.9,
      ratios: [{ label: 'півтон', numerator: 16, denominator: 15 }],
      speedOfSoundMps: speed,
      geometry: {
        boreRadiusM: radius,
        holeDiameterM: 0.006,
        wallThicknessM: 0.003,
        physicalBoreLengthM: 0.55,
      },
    });
    expect(semitone!.fromOpenEndMm).toBeCloseTo(74.8, 0);

    // The naive formula gives the position from the open end too, so both are comparable.
    const naiveMm = (effectiveLengthFromFundamental(153.9, speed) / (16 / 15)) * 1000;
    expect(naiveMm).toBeGreaterThan(500);           // 522 mm from the open end
    expect(550 - naiveMm).toBeLessThan(30);          // i.e. 28 mm from the mouthpiece
    expect(semitone!.fromOpenEndMm).toBeLessThan(naiveMm - 400);
  });

  it('keeps the vent and the tone hole apart, because they are different devices', () => {
    const effective = effectiveLengthFromFundamental(153.9, speed);
    // The vent sits a third of the way from the mouthpiece; the tone hole is
    // measured from the open end. Convert both to one reference before comparing.
    const ventFromOpenEndMm = 550 - (effective / 3) * 1000;
    const toneHoleFromOpenEndMm = 74.8;
    expect(ventFromOpenEndMm).toBeGreaterThan(350);
    expect(Math.abs(toneHoleFromOpenEndMm - ventFromOpenEndMm)).toBeGreaterThan(250);
  });

  it('explains the mechanism: a pressure node of the third, high pressure of the first', () => {
    const third = (fraction: number) => Math.abs(Math.cos((3 * Math.PI * fraction) / 2));
    const first = (fraction: number) => Math.abs(Math.cos((Math.PI * fraction) / 2));
    expect(third(1 / 3)).toBeLessThan(0.01);
    expect(first(1 / 3)).toBeGreaterThan(0.8);
    // Near the mouthpiece the third is just as strong as the first: a vent there kills everything.
    expect(third(0.083)).toBeGreaterThan(0.9);
    expect(first(0.083)).toBeGreaterThan(0.98);
  });

  it('states the decision rule and the recommendation it leads to', () => {
    expect(doc).toContain('зробити простіше');
    expect(doc).toContain('Свердлити нуль задніх отворів у першій збірці');
  });

  it('says what a thumb hole cannot buy, because that is the crux', () => {
    // The second register does not repeat the first on a twelfth-overblowing tube.
    expect(doc).toContain('Купити її задніми отворами неможливо');
    expect(doc).toContain('+19 півтонів');
  });

  it('keeps both research reports in the repository and linked', () => {
    expect(existsSync(`${root}/docs/THUMB-HOLES-ORGANOLOGY.md`)).toBe(true);
    expect(existsSync(`${root}/docs/THUMB-HOLES-ACOUSTICS.md`)).toBe(true);
    expect(doc).toContain('THUMB-HOLES-ORGANOLOGY.md');
    expect(doc).toContain('THUMB-HOLES-ACOUSTICS.md');
  });

  it('does not claim two vents are possible', () => {
    expect(doc).toContain('Двох вентилів не буває');
  });
});

/**
 * Рішення власника від 2026-12-04: один регістровий отвір під лівий великий
 * палець. Документ має це фіксувати — і не обіцяти октаву, якої не буде.
 */
describe('Register vent decision', () => {
  const bansax = readFileSync(`${root}/docs/BANSAX.md`, 'utf8');
  const thumbs = readFileSync(`${root}/docs/THUMB_HOLES.md`, 'utf8');

  it('records the decision, not the old "do not drill"', () => {
    expect(bansax).toContain('Рішення власника: один регістровий отвір під лівий великий палець');
    expect(thumbs).toContain('Рішення власника (2026-12-04)');
  });

  it('says plainly that it gives a twelfth, not an octave', () => {
    expect(bansax).toContain('дванадцяту, не октаву');
    // The instrument cannot produce even harmonics at all.
    expect(bansax).toContain('парних гармонік немає взагалі');
  });

  it('keeps the one-hole rule that does not depend on the decision', () => {
    expect(thumbs).toContain('один, не два');
  });

  it('gives a procedure that is not irreversible', () => {
    // A hole cannot be un-drilled, so the document must send the maker to a
    // temporary test first.
    expect(bansax).toContain('Тимчасовий отвір');
    expect(bansax).toContain('Тільки після вдалої проби');
  });

  it('warns against the half-length hole, which kills both modes', () => {
    expect(bansax).toContain('L/2');
    expect(bansax).toContain('не робити');
  });
});
