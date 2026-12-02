/**
 * Роувінг для маркерів кола: один крок Tab на все коло, стрілки — всередині.
 *
 * Досі кожен маркер мав `tabindex="0"`. У хроматичному профілі їх дванадцять,
 * разом з альтернативними інтонаціями — більше. Це означає, що користувач
 * клавіатури мусить пройти двадцять із гаком кроків Tab, щоб дістатися до
 * наступного контролю після кола. Кожен крок — це вибір, якого ніхто не просив.
 *
 * Стандартне рішення для групи однакових елементів — один елемент у порядку
 * Tab, решта досяжні стрілками. Рішення про те, куди перемістити фокус,
 * винесене сюди, у чисту функцію: його легко перевірити тестом, і воно не
 * залежить від DOM.
 */

/** Куди перемістити фокус за натиснутою клавішею; null — клавіша не наша. */
export type RovingMove = 'next' | 'previous' | 'first' | 'last' | null;

/**
 * Прочитати клавішу як переміщення всередині групи.
 *
 * Вісім напрямків, бо коло читають і як список (вгору/вниз), і як коло
 * (вліво/вправо). Home і End — звична обіцянка: початок і кінець групи.
 */
export function rovingMoveForKey(key: string): RovingMove {
  switch (key) {
    case 'ArrowRight':
    case 'ArrowDown':
      return 'next';
    case 'ArrowLeft':
    case 'ArrowUp':
      return 'previous';
    case 'Home':
      return 'first';
    case 'End':
      return 'last';
    default:
      return null;
  }
}

/**
 * Обчислити новий індекс у групі з `count` елементів.
 *
 * Перехід по колу навмисний: на круговому циферблаті «після останнього» — це
 * перший, і зупинка на краю читалась би як поломка, а не як межа списку.
 *
 * Коли елементів немає, повертається -1: індексу, на який можна поставити фокус,
 * не існує, і вигадувати 0 означало б обіцяти елемент, якого немає.
 */
export function rovingIndex(current: number, count: number, move: RovingMove): number {
  if (count <= 0 || move === null) return -1;
  if (count === 1) return 0;

  const safeCurrent = current < 0 || current >= count ? 0 : current;

  switch (move) {
    case 'next':
      return (safeCurrent + 1) % count;
    case 'previous':
      return (safeCurrent - 1 + count) % count;
    case 'first':
      return 0;
    case 'last':
      return count - 1;
    default:
      return -1;
  }
}

/**
 * Який маркер має бути в порядку Tab.
 *
 * Це активна ціль, якщо вона серед маркерів: тоді Tab приводить туди, де
 * користувач зупинився, а не на початок кола. Якщо цілі серед маркерів немає
 * (профіль її не містить) — перший.
 */
export function rovingTabStop(activeIndex: number, count: number): number {
  if (count <= 0) return -1;
  if (activeIndex < 0 || activeIndex >= count) return 0;
  return activeIndex;
}
