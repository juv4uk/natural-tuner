/**
 * Порівняння систем інтонування між собою (напрям координатора програми).
 *
 * Питання 7 програми: «які закономірності можна виявити, порівнюючи незалежні
 * музичні традиції?» Відповідь не може бути прозою — її треба порахувати, інакше
 * вона тримається на враженні.
 *
 * Модуль навмисно не знає нічого про культури: він бере набори висот у центах і
 * каже, де вони збігаються, а де розходяться. Джерела збігів — у документах.
 */

export interface DegreeCents {
  id: string;
  label: string;
  /** Висота відносно тоніки, у центах. */
  cents: number;
}

export interface SystemDegrees {
  /** Стабільний id системи. */
  id: string;
  /** Назва для читання. */
  label: string;
  degrees: DegreeCents[];
}

export interface DegreeMatch {
  aId: string;
  bId: string;
  /** Розбіжність у центах (модуль). */
  gapCents: number;
}

export interface ComparisonResult {
  matches: DegreeMatch[];
  unmatchedA: DegreeCents[];
  unmatchedB: DegreeCents[];
  /** Найбільша розбіжність серед знайдених пар. */
  worstGapCents: number;
  /** Середня розбіжність знайдених пар. */
  meanGapCents: number;
}

/** Згортає висоту в одну октаву [0, 1200). */
export function foldToOctave(cents: number): number {
  const wrapped = ((cents % 1200) + 1200) % 1200;
  return wrapped;
}

/**
 * Зіставляє два набори за найближчими висотами.
 *
 * Жадібний алгоритм: спершу найменші розбіжності, кожен ступінь використовується
 * один раз. Для наборів до кількох десятків ступенів цього досить, і це
 * передбачуваніше за оптимум, який іноді зіставляє «дивні» пари заради суми.
 */
export function compareSystems(
  a: SystemDegrees,
  b: SystemDegrees,
  toleranceCents = 25,
): ComparisonResult {
  if (!(toleranceCents > 0)) {
    throw new RangeError('Допуск мусить бути додатним.');
  }

  const candidates: DegreeMatch[] = [];
  for (const degreeA of a.degrees) {
    for (const degreeB of b.degrees) {
      const gapCents = Math.abs(foldToOctave(degreeA.cents) - foldToOctave(degreeB.cents));
      const folded = Math.min(gapCents, 1200 - gapCents);
      if (folded <= toleranceCents) {
        candidates.push({ aId: degreeA.id, bId: degreeB.id, gapCents: folded });
      }
    }
  }

  candidates.sort((left, right) => left.gapCents - right.gapCents);

  const usedA = new Set<string>();
  const usedB = new Set<string>();
  const matches: DegreeMatch[] = [];
  for (const candidate of candidates) {
    if (usedA.has(candidate.aId) || usedB.has(candidate.bId)) continue;
    usedA.add(candidate.aId);
    usedB.add(candidate.bId);
    matches.push(candidate);
  }

  const gaps = matches.map((match) => match.gapCents);
  return {
    matches,
    unmatchedA: a.degrees.filter((degree) => !usedA.has(degree.id)),
    unmatchedB: b.degrees.filter((degree) => !usedB.has(degree.id)),
    worstGapCents: gaps.length > 0 ? Math.max(...gaps) : Number.POSITIVE_INFINITY,
    meanGapCents: gaps.length > 0 ? gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length : Number.POSITIVE_INFINITY,
  };
}

export interface SharedDegree {
  /** Висота в центах (за першим набором, де вона зустрілася). */
  cents: number;
  /** Системи, у яких є ступінь у межах допуску. */
  systems: string[];
}

/**
 * Спільні висоти для кількох систем.
 *
 * Повертає лише ті висоти, що зустрічаються щонайменше в `minSystems` системах:
 * «спільна структура» — це не «щось схоже десь», а конкретне число, яке є в усіх.
 */
export function sharedDegrees(
  systems: SystemDegrees[],
  toleranceCents = 25,
  minSystems = systems.length,
): SharedDegree[] {
  if (systems.length === 0) return [];

  const result: SharedDegree[] = [];
  for (const degree of systems[0]!.degrees) {
    const cents = foldToOctave(degree.cents);
    const present = [systems[0]!.id];
    for (const system of systems.slice(1)) {
      const hit = system.degrees.some(
        (candidate) => Math.min(
          Math.abs(foldToOctave(candidate.cents) - cents),
          1200 - Math.abs(foldToOctave(candidate.cents) - cents),
        ) <= toleranceCents,
      );
      if (hit) present.push(system.id);
    }
    if (present.length >= minSystems) {
      result.push({ cents, systems: present });
    }
  }

  // Одна висота може прийти з двох близьких ступенів першого набору — зливаємо.
  const merged: SharedDegree[] = [];
  for (const entry of result) {
    const existing = merged.find((candidate) => Math.abs(candidate.cents - entry.cents) <= toleranceCents);
    if (existing) {
      for (const id of entry.systems) {
        if (!existing.systems.includes(id)) existing.systems.push(id);
      }
    } else {
      merged.push({ cents: entry.cents, systems: [...entry.systems] });
    }
  }
  return merged.sort((left, right) => left.cents - right.cents);
}

/** Різниця між двома висотами в центах, з урахуванням октави. */
export function centsGap(first: number, second: number): number {
  const raw = Math.abs(foldToOctave(first) - foldToOctave(second));
  return Math.min(raw, 1200 - raw);
}
