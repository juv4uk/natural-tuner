/**
 * Клавіатура циферблата як чисте рішення, а не як обробник подій.
 *
 * ## Навіщо виносити
 *
 * Логіка «яка клавіша куди веде» жила всередині `keydown` у `main.ts`. Перевірити
 * її можна було лише пошуком рядків у вихідному файлі — тобто тест стверджував,
 * що код **написаний певним чином**, а не що він **робить** те, що треба.
 *
 * Такий тест ламається від безпечного перейменування й проходить, коли обробник
 * ніколи не викликається. Тут рішення відділене від DOM: функція бере клавішу,
 * поточний індекс і кількість маркерів — і каже, що має статися.
 *
 * ## Що вирішується, а що ні
 *
 * Модуль не знає про `event.preventDefault()`, про фокус і про розмітку. Він
 * відповідає лише на питання «куди»; браузерні речі лишаються в інтерфейсі.
 * Тому його можна перевірити без jsdom.
 */

export type DialKeyAction =
  /** Перевести фокус на маркер з індексом `index`. */
  | { kind: 'focus'; index: number }
  /** Активувати поточний маркер (вибір ноти). */
  | { kind: 'activate' }
  /** Клавіша не стосується циферблата — обробник не має втручатися. */
  | { kind: 'ignore' };

/**
 * Куди веде натиснута клавіша.
 *
 * Стрілки йдуть по колу: циферблат замкнений, і на останньому ступені «вправо»
 * означає перший, а не «нічого». Home і End стрибають на краї, Enter і пробіл
 * вибирають — це звична поведінка для віджета з роллю, схожою на listbox.
 */
export function resolveDialKey(key: string, index: number, count: number): DialKeyAction {
  if (!Number.isInteger(index) || index < 0) {
    throw new RangeError('Індекс маркера мусить бути цілим і невід’ємним.');
  }
  if (!Number.isInteger(count) || count < 0) {
    throw new RangeError('Кількість маркерів мусить бути цілим і невід’ємним.');
  }
  if (count === 0) return { kind: 'ignore' };
  if (index >= count) {
    throw new RangeError('Індекс маркера поза межами циферблата.');
  }

  switch (key) {
    case 'ArrowRight':
    case 'ArrowDown':
      return { kind: 'focus', index: (index + 1) % count };
    case 'ArrowLeft':
    case 'ArrowUp':
      return { kind: 'focus', index: (index - 1 + count) % count };
    case 'Home':
      return { kind: 'focus', index: 0 };
    case 'End':
      return { kind: 'focus', index: count - 1 };
    case 'Enter':
    case ' ':
      return { kind: 'activate' };
    default:
      return { kind: 'ignore' };
  }
}
