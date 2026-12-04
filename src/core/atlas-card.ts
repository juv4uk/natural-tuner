/**
 * Формат картки атласу: типи й перевірка (див. docs/ATLAS_DATA_MODEL.md).
 *
 * Головна вимога завдання — не змішувати відношення й абсолютну висоту — тут
 * виражена структурою: `degrees` описує інтервали, `reference` описує опору, і
 * друге є необов'язковим. Перевірка повертає список проблем, а не кидає виняток:
 * дослідницькі дані бувають неповними, і це нормальний стан, а не помилка.
 */

export interface RationalRatio {
  numerator: number;
  denominator: number;
}

export type ConstructionMethod =
  | 'rational-set'
  | 'equal-division'
  | 'generated-cycle'
  | 'measured'
  | 'other';

export interface AtlasDegree {
  id: string;
  label: string;
  /** Пара цілих. Відсутня для систем, що не є раціональними. */
  ratio?: RationalRatio;
  /** Похідне від `ratio`; для нераціональних систем — єдине джерело висоти. */
  cents?: number;
  /**
   * Ступінь, для якого джерело задає лише **позицію в структурі**, без розміру.
   *
   * Це не незаповнене поле, а властивість системи: у 22 шруті за Бгаратою
   * відомий розподіл кількості інтервалів між сварами (4-3-2-4-4-3-2), але
   * розміри кроків джерелом не задані. Вигадувати їм центи означало б зробити
   * реконструкцію схожою на факт.
   */
  topological?: true;
}

export interface AtlasReference {
  noteId: string;
  frequencyHz: number;
  /** Звідки взято саме це число — обов'язкове, інакше опора виглядає як факт. */
  source: string;
}

export interface AtlasEvidence {
  mathematical?: 'fact' | 'derived' | 'reconstruction';
  historical?: 'attested' | 'disputed' | 'unknown';
  practice?: 'documented' | 'reported' | 'unknown';
  acoustic?: 'measured' | 'modelled' | 'none';
}

export interface AtlasSource {
  kind: 'primary' | 'peer-reviewed' | 'specialist' | 'institutional' | 'measurement' | 'other';
  citation: string;
  locator?: string;
  /** Що саме джерело підтверджує. Без цього посилання стає мертвим. */
  supports: string;
}

export interface AtlasCard {
  id: string;
  names: { uk: string; native?: string; transliteration?: string };
  culture?: { region?: string; period?: string };
  tonic?: { label: string; role: string };
  degrees: AtlasDegree[];
  reference?: AtlasReference;
  construction: { method: ConstructionMethod; divisions?: number; description?: string };
  sources: AtlasSource[];
  evidence?: AtlasEvidence;
  openQuestions?: string[];
}

/** Центи з пари цілих: 1200·log₂(n/d). */
export function centsFromRatio(ratio: RationalRatio): number {
  if (!(ratio.numerator > 0) || !(ratio.denominator > 0)) {
    throw new RangeError('Чисельник і знаменник мусять бути додатними.');
  }
  return 1200 * Math.log2(ratio.numerator / ratio.denominator);
}

export interface CardProblem {
  path: string;
  message: string;
}

export interface ValidateOptions {
  /** Допустима розбіжність між `cents` і дробом. Default 0.01 цента. */
  centsTolerance?: number;
}

/**
 * Перевіряє картку й повертає все, що з нею не так.
 *
 * Навмисно не кидає виняток: половина реальних карток буде неповною, і дослідник
 * має бачити повний список прогалин, а не першу.
 */
export function validateCard(card: AtlasCard, options: ValidateOptions = {}): CardProblem[] {
  const tolerance = options.centsTolerance ?? 0.01;
  const problems: CardProblem[] = [];
  const push = (path: string, message: string) => problems.push({ path, message });

  if (!card.id || !/^[a-z0-9][a-z0-9-]*$/.test(card.id)) {
    push('id', 'мусить бути латиницею в нижньому регістрі, без пробілів');
  }
  if (!card.names?.uk) push('names.uk', 'українська назва обовʼязкова');

  if (!Array.isArray(card.degrees) || card.degrees.length === 0) {
    push('degrees', 'система без ступенів не є системою');
  } else {
    const ids = new Set<string>();
    card.degrees.forEach((degree, index) => {
      if (!degree.id) push(`degrees[${index}].id`, 'порожній id');
      if (ids.has(degree.id)) push(`degrees[${index}].id`, `дубль id «${degree.id}»`);
      ids.add(degree.id);

      if (!degree.label) push(`degrees[${index}].label`, 'ступінь без назви');

      const hasRatio = Boolean(degree.ratio);
      const hasCents = typeof degree.cents === 'number';
      // Топологічний ступінь висоти не має за визначенням — і не мусить.
      if (!hasRatio && !hasCents && degree.topological !== true) {
        push(`degrees[${index}]`, 'немає ні відношення, ні центів — ступінь без висоти');
      }
      if (hasRatio) {
        const { numerator, denominator } = degree.ratio!;
        if (!(numerator > 0) || !(denominator > 0)) {
          push(`degrees[${index}].ratio`, 'чисельник і знаменник мусять бути додатними');
        } else if (hasCents) {
          const derived = centsFromRatio(degree.ratio!);
          if (Math.abs(derived - degree.cents!) > tolerance) {
            push(
              `degrees[${index}].cents`,
              `записано ${degree.cents}, а з дробу виходить ${derived.toFixed(3)}`,
            );
          }
        }
      }
    });
  }

  if (card.reference) {
    if (!(card.reference.frequencyHz > 0)) {
      push('reference.frequencyHz', 'опора мусить бути додатною частотою');
    }
    if (!card.reference.source) {
      push('reference.source', 'опора без джерела виглядає як факт, яким не є');
    }
    if (!card.degrees?.some((degree) => degree.id === card.reference!.noteId)) {
      push('reference.noteId', 'опора вказує на ступінь, якого немає в системі');
    }
  }

  if (card.construction?.method === 'equal-division') {
    if (!Number.isInteger(card.construction.divisions) || (card.construction.divisions ?? 0) < 2) {
      push('construction.divisions', 'поділ октави потребує цілої кількості частин ≥ 2');
    }
    if (card.degrees?.some((degree) => degree.ratio)) {
      push('degrees', 'рівномірний поділ не має раціональних ступенів — 2^(1/n) не дріб');
    }
  }

  if (!Array.isArray(card.sources) || card.sources.length === 0) {
    push('sources', 'картка без джерел не входить до атласу');
  } else {
    card.sources.forEach((source, index) => {
      if (!source.citation) push(`sources[${index}].citation`, 'порожнє посилання');
      if (!source.supports) push(`sources[${index}].supports`, 'не сказано, що джерело підтверджує');
    });
  }

  return problems;
}

/** Картка чинна, якщо в ній немає жодної проблеми. */
export function isCardValid(card: AtlasCard, options: ValidateOptions = {}): boolean {
  return validateCard(card, options).length === 0;
}
