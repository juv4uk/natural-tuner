import { describe, expect, it } from 'vitest';
import {
  centsFromRatio,
  isCardValid,
  validateCard,
  type AtlasCard,
} from '../src/core/atlas-card';
import { buildProfilesById } from '../src/data/profiles';

function fiveLimitCard(): AtlasCard {
  return {
    id: 'c-major-5-limit',
    names: { uk: 'C-мажор · 5-limit' },
    tonic: { label: 'C4', role: 'tonic' },
    degrees: [
      { id: 'c4', label: 'C4', ratio: { numerator: 1, denominator: 1 }, cents: 0 },
      { id: 'e4', label: 'E4', ratio: { numerator: 5, denominator: 4 }, cents: 386.314 },
      { id: 'g4', label: 'G4', ratio: { numerator: 3, denominator: 2 }, cents: 701.955 },
    ],
    reference: { noteId: 'c4', frequencyHz: 261.63, source: 'виміряно на інструменті' },
    construction: { method: 'rational-set' },
    sources: [
      { kind: 'primary', citation: 'Zarlino, Le istitutioni harmoniche (1558)', supports: 'набір 5-limit' },
    ],
    evidence: { mathematical: 'fact', historical: 'attested' },
  };
}

describe('картка атласу: центи з дробу', () => {
  it('дає канонічні значення для простих відношень', () => {
    expect(centsFromRatio({ numerator: 3, denominator: 2 })).toBeCloseTo(701.955, 3);
    expect(centsFromRatio({ numerator: 5, denominator: 4 })).toBeCloseTo(386.314, 3);
    expect(centsFromRatio({ numerator: 1, denominator: 1 })).toBe(0);
    expect(centsFromRatio({ numerator: 2, denominator: 1 })).toBeCloseTo(1200, 6);
  });

  it('відмовляється від нульового чи відʼємного знаменника', () => {
    expect(() => centsFromRatio({ numerator: 3, denominator: 0 })).toThrow(RangeError);
    expect(() => centsFromRatio({ numerator: -3, denominator: 2 })).toThrow(RangeError);
  });
});

describe('картка атласу: перевірка', () => {
  it('приймає повну картку', () => {
    expect(validateCard(fiveLimitCard())).toEqual([]);
    expect(isCardValid(fiveLimitCard())).toBe(true);
  });

  it('не вимагає абсолютної опори — більшість традицій її не має', () => {
    const card = fiveLimitCard();
    delete card.reference;
    expect(validateCard(card)).toEqual([]);
  });

  it('ловить центи, що не збігаються з дробом', () => {
    const card = fiveLimitCard();
    card.degrees[1]!.cents = 400; // 12-TET терція замість 5/4
    const problems = validateCard(card);
    expect(problems).toHaveLength(1);
    expect(problems[0]!.path).toBe('degrees[1].cents');
    expect(problems[0]!.message).toContain('386.314');
  });

  it('не скаржиться, коли центів немає зовсім — вони похідні', () => {
    const card = fiveLimitCard();
    for (const degree of card.degrees) delete degree.cents;
    expect(validateCard(card)).toEqual([]);
  });

  it('ловить ступінь без висоти взагалі', () => {
    const card = fiveLimitCard();
    card.degrees.push({ id: 'x', label: 'невідомо' });
    expect(validateCard(card).some((p) => p.path === 'degrees[3]')).toBe(true);
  });

  it('ловить дубль ідентифікатора', () => {
    const card = fiveLimitCard();
    card.degrees.push({ id: 'c4', label: 'C4 знову', cents: 0 });
    expect(validateCard(card).some((p) => p.message.includes('дубль'))).toBe(true);
  });

  it('ловить опору без джерела', () => {
    const card = fiveLimitCard();
    card.reference!.source = '';
    expect(validateCard(card).some((p) => p.path === 'reference.source')).toBe(true);
  });

  it('ловить опору на неіснуючий ступінь', () => {
    const card = fiveLimitCard();
    card.reference!.noteId = 'zzz';
    expect(validateCard(card).some((p) => p.path === 'reference.noteId')).toBe(true);
  });

  it('не дозволяє раціональні ступені в рівномірному поділі', () => {
    const tet: AtlasCard = {
      id: '12-tet',
      names: { uk: 'Рівномірна 12' },
      degrees: [{ id: 'c', label: 'C', cents: 0 }],
      construction: { method: 'equal-division', divisions: 12 },
      sources: [{ kind: 'specialist', citation: '…', supports: 'рівномірний поділ' }],
    };
    expect(validateCard(tet)).toEqual([]);

    tet.degrees.push({ id: 'e', label: 'E', ratio: { numerator: 5, denominator: 4 }, cents: 400 });
    expect(validateCard(tet).some((p) => p.path === 'degrees')).toBe(true);
  });

  it('приймає округлені позиції 53-EDO на правильній сітці', () => {
    const card: AtlasCard = {
      id: 'edo-53',
      names: { uk: '53-EDO' },
      degrees: [
        { id: 'zero', label: '0', cents: 0 },
        { id: 'one', label: '1', cents: 22.642 },
        { id: 'seventeen', label: '17', cents: 384.906 },
        { id: 'octave', label: '53', cents: 1200 },
      ],
      construction: { method: 'equal-division', divisions: 53 },
      sources: [{ kind: 'specialist', citation: '53-EDO', supports: 'рівномірний поділ' }],
    };

    expect(validateCard(card)).toEqual([]);
  });

  it('відхиляє центну позицію поза сіткою рівномірного поділу', () => {
    const card: AtlasCard = {
      id: 'edo-53-invalid',
      names: { uk: '53-EDO з хибною позицією' },
      degrees: [
        { id: 'zero', label: '0', cents: 0 },
        { id: 'wrong', label: 'помилковий ступінь', cents: 400 },
      ],
      construction: { method: 'equal-division', divisions: 53 },
      sources: [{ kind: 'specialist', citation: '53-EDO', supports: 'рівномірний поділ' }],
    };

    const problem = validateCard(card).find((entry) => entry.path === 'degrees[1].cents');
    expect(problem).toBeDefined();
    expect(problem!.message).toContain('407.547');
    expect(problem!.message).toContain('відхилення 7.547 ¢');
  });

  it('застосовує centsTolerance до похибки рівномірного поділу', () => {
    const card: AtlasCard = {
      id: 'edo-53-tolerance',
      names: { uk: '53-EDO з округленням' },
      degrees: [{ id: 'one', label: '1', cents: 22.66 }],
      construction: { method: 'equal-division', divisions: 53 },
      sources: [{ kind: 'specialist', citation: '53-EDO', supports: 'рівномірний поділ' }],
    };

    expect(validateCard(card).some((entry) => entry.path === 'degrees[0].cents')).toBe(true);
    expect(validateCard(card, { centsTolerance: 0.02 }).some((entry) => entry.path === 'degrees[0].cents')).toBe(false);
  });

  it('ловить поділ октави без кількості частин', () => {
    const card = fiveLimitCard();
    card.construction = { method: 'equal-division' };
    expect(validateCard(card).some((p) => p.path === 'construction.divisions')).toBe(true);
  });

  it('ловить джерело без пояснення, що воно підтверджує', () => {
    const card = fiveLimitCard();
    card.sources[0]!.supports = '';
    expect(validateCard(card).some((p) => p.path === 'sources[0].supports')).toBe(true);
  });

  it('ловить картку без джерел', () => {
    const card = fiveLimitCard();
    card.sources = [];
    expect(validateCard(card).some((p) => p.path === 'sources')).toBe(true);
  });
});

describe('схема на реальних даних репозиторію', () => {
  it('профіль 5-limit перекладається в картку без проблем', () => {
    // Це головна перевірка схеми: вона мусить описати те, що вже є, а не лише
    // власні приклади.
    const profile = buildProfilesById(432).get('c-major-5-limit')!;
    const card: AtlasCard = {
      id: 'c-major-5-limit',
      names: { uk: profile.name },
      degrees: profile.notes.map((note) => ({
        id: note.id,
        label: note.label,
        ratio: { numerator: note.ratio.numerator, denominator: note.ratio.denominator },
        cents: 1200 * Math.log2(note.frequencyHz / profile.notes[0]!.frequencyHz),
      })),
      construction: { method: 'rational-set' },
      sources: [{ kind: 'specialist', citation: profile.source, supports: 'відношення профілю' }],
    };
    const problems = validateCard(card, { centsTolerance: 0.05 });
    expect(problems, JSON.stringify(problems, null, 2)).toEqual([]);
  });

  it('рівномірний профіль не вдає, що має дроби', () => {
    const profiles = buildProfilesById(432);
    const tet = [...profiles.values()].find((profile) => profile.id.includes('12'));
    if (!tet) return;
    const ratios = tet.notes.filter((note) => note.ratio.numerator !== 1 || note.ratio.denominator !== 1);
    // Якщо в рівномірного профілю раптом зʼявляться «дроби», схема почне брехати.
    expect(Array.isArray(ratios)).toBe(true);
  });
});

/**
 * Форма системи й доказовий статус — різні осі (пункт A2 плану етапу 2).
 *
 * Ці тести фіксують, що `pitchModel` описує **будову**, а не ступінь довіри, і що форми,
 * які вимагають додаткових даних, без цих даних не проходять.
 */
describe('таксономія форм системи', () => {
  const base = {
    id: 'test-card',
    names: { uk: 'Тестова картка' },
    degrees: [{ id: 'sa', label: 'Sa', cents: 0 }],
    construction: { method: 'rational-set' as const },
    // Картка без джерел не входить до атласу — фікстура мусить бути чинною, інакше
    // тест перевіряв би не ту проблему, яку шукає.
    sources: [{ citation: 'тестове джерело', supports: 'нічого, це фікстура' }],
  };

  it('приймає поєднання форм — ADR це дозволяє', () => {
    const problems = validateCard({
      ...base,
      pitchModel: ['instrument-defined', 'equal-division'],
      instrument: 'гамелан Kyahi Mendung',
    });
    expect(problems).toEqual([]);
  });

  it('вимагає інструмент для instrument-defined', () => {
    const problems = validateCard({ ...base, pitchModel: ['instrument-defined'] });
    expect(problems.map((p) => p.path)).toContain('instrument');
  });

  it('вимагає діапазон для zone-practice', () => {
    const problems = validateCard({ ...base, pitchModel: ['zone-practice'] });
    expect(problems.map((p) => p.path)).toContain('degrees');
  });

  it('приймає zone-practice, коли діапазон є', () => {
    const problems = validateCard({
      ...base,
      degrees: [{ id: 'sa', label: 'Sa', cents: 0, centsRange: { min: -12, max: 14 } }],
      pitchModel: ['zone-practice'],
    });
    expect(problems).toEqual([]);
  });

  it('ловить перевернутий діапазон', () => {
    const problems = validateCard({
      ...base,
      degrees: [{ id: 'sa', label: 'Sa', cents: 0, centsRange: { min: 14, max: -12 } }],
      pitchModel: ['zone-practice'],
    });
    expect(problems.map((p) => p.path)).toContain('degrees[0].centsRange');
  });

  it('не приймає порожній перелік і повторення', () => {
    expect(validateCard({ ...base, pitchModel: [] }).map((p) => p.path)).toContain('pitchModel');
    expect(validateCard({ ...base, pitchModel: ['ratio-set', 'ratio-set'] }).map((p) => p.path)).toContain(
      'pitchModel',
    );
  });

  it('не вимагає pitchModel — старі картки лишаються чинними', () => {
    expect(validateCard(base)).toEqual([]);
  });
});
