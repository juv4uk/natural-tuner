/**
 * Чи пояснюють негармонічні партикули розтягнуту октаву гамелану?
 *
 * Минулого разу я припустив, що стрій іде «за партикулами, а не за 2:1», і назвав
 * це перевірною гіпотезою. Ось перевірка: модель, яка зіставляє партикули, дає
 * передбачення — і воно не збігається з виміряним, причому **в інший бік**.
 *
 * Це не поразка: заперечене передбачення — теж результат, і він звужує пояснення.
 */

export interface PartialSet {
  /** Частоти партикул відносно основної (перша = 1). */
  ratios: number[];
  /** Що це за спектр. */
  label: string;
}

/** Гармонічний спектр: 1, 2, 3, 4, … */
export function harmonicPartials(count = 8): PartialSet {
  return {
    label: 'гармонічний',
    ratios: Array.from({ length: count }, (_, index) => index + 1),
  };
}

/**
 * Вільний брус у згині: частоти ∝ (2n+1)².
 *
 * Це класичний результат для вільно-вільного стрижня; дає 1 : 9 : 25 : 49.
 * Спектри реальних барів гамелану відхиляються від цього (є «pencon», потовщення),
 * але як перше наближення модель саме така.
 */
export function freeFreeBarPartials(count = 4): PartialSet {
  return {
    label: 'вільний брус (2n+1)²',
    ratios: Array.from({ length: count }, (_, index) => (2 * index + 1) ** 2),
  };
}

/**
 * Струна зі скінченною жорсткістю: f_n = n·f₀·√(1 + B·n²).
 *
 * B — параметр негармонічності; для фортепіано порядок 10⁻⁴…10⁻³.
 */
export function stiffStringPartials(inharmonicity: number, count = 8): PartialSet {
  if (!Number.isFinite(inharmonicity) || inharmonicity < 0) {
    throw new RangeError('Параметр негармонічності не може бути від’ємним.');
  }
  return {
    label: `струна з B = ${inharmonicity}`,
    ratios: Array.from({ length: count }, (_, index) => {
      const n = index + 1;
      return n * Math.sqrt(1 + inharmonicity * n * n);
    }),
  };
}

export interface Coincidence {
  /** Відношення основної верхньої ноти до нижньої. */
  ratio: number;
  /** У центах. */
  cents: number;
  /** Партикула нижньої ноти, що збіглася. */
  lowerPartial: number;
  /** Партикула верхньої ноти. */
  upperPartial: number;
}

/**
 * Найближче до октави зіставлення партикул.
 *
 * Якщо настроювач зводить партикулу нижньої ноти з партикулою верхньої, отримане
 * відношення основ визначається спектром, а не числом 2.
 */
export function nearestOctaveCoincidence(partials: PartialSet, toleranceRatio = 0.35): Coincidence | null {
  let best: Coincidence | null = null;
  for (let upperIndex = 1; upperIndex < partials.ratios.length; upperIndex += 1) {
    for (let lowerIndex = 0; lowerIndex < upperIndex; lowerIndex += 1) {
      const ratio = partials.ratios[upperIndex]! / partials.ratios[lowerIndex]!;
      if (Math.abs(ratio - 2) > toleranceRatio) continue;
      if (best === null || Math.abs(ratio - 2) < Math.abs(best.ratio - 2)) {
        best = {
          ratio,
          cents: 1200 * Math.log2(ratio),
          lowerPartial: lowerIndex + 1,
          upperPartial: upperIndex + 1,
        };
      }
    }
  }
  return best;
}

/** Розтяг октави, який дає зіставлення партикул, у центах від 1200. */
export function predictedOctaveStretchCents(partials: PartialSet): number | null {
  const coincidence = nearestOctaveCoincidence(partials);
  return coincidence === null ? null : coincidence.cents - 1200;
}

/**
 * Який параметр негармонічності дав би заданий розтяг октави.
 *
 * Для зіставлення 1-ї та 2-ї партикул: f₂/f₁ = 2·√((1 + 4B)/(1 + B)).
 * Розв'язуємо відносно B — щоб було видно, чи потрібне реалістичне значення.
 */
export function inharmonicityForStretch(stretchCents: number): number {
  if (!Number.isFinite(stretchCents) || stretchCents < 0) {
    throw new RangeError('Розтяг октави мусить бути скінченним і невід’ємним: інакше B вийде від’ємним.');
  }
  const target = 2 * Math.pow(2, stretchCents / 1200);
  const squared = (target / 2) ** 2;
  // (1 + 4B)/(1 + B) = squared  →  B = (squared − 1)/(4 − squared)
  const denominator = 4 - squared;
  if (denominator <= 0) {
    throw new RangeError('Такий розтяг недосяжний цією моделлю.');
  }
  return (squared - 1) / denominator;
}
