/**
 * Відтворювана математична таблиця мод для конкретної моделі прямокутного
 * бара з вільними кінцями, використаної Carterette, Kendall & DeVale (1993).
 *
 * Це дослідницький скрипт, не production DSP/API. Він не передбачає інтервалів
 * між різними нотами або баровими інструментами.
 *
 * Джерело: J. Acoust. Soc. Jpn. (E) 14(6), 1993, Eq. (1), printed p. 387,
 * Table 1, pp. 387–388; DOI: 10.1250/ast.14.383.
 */

export const CARTERETTE_FREE_RECTANGULAR_BAR_M = [
  3.0112,
  5,
  7,
  9,
  11,
] as const;

/**
 * Нормалізовані теоретичні моди: f(m) / f(3.0112) = (m / 3.0112)^2.
 * Вихідні значення таблиці округлені в публікації до двох десяткових знаків.
 */
export function theoreticalFreeRectangularBarModeRatios(): number[] {
  const [fundamental, ...higherModes] = CARTERETTE_FREE_RECTANGULAR_BAR_M;
  return [
    1,
    ...higherModes.map((mode) => (mode / fundamental) ** 2),
  ];
}

/**
 * Відношення, наведені в Table 1 для конкретного Saron Barung S1.
 * Додаткова мода ~4.96 позначена окремо: вона не є одним із розв'язків Eq. (1).
 */
export const MEASURED_SARON_BARUNG_S1_MODE_RATIOS = {
  fundamental: 1,
  secondMode: 2.89,
  additionalNearFifthHarmonic: 4.96,
  thirdMode: 5.60,
  fourthMode: 9.13,
} as const;
