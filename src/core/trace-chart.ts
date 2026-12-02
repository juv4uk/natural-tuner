import type { OrnamentPhase, PitchTracePoint } from './ornament';

/**
 * Геометрія графіка траєкторії висоти.
 *
 * ## Навіщо окремий модуль
 *
 * Панель орнаментики показувала числа: середнє відхилення, кількість зворотів,
 * глибину модуляції. Але музикант упізнає свій meend очима, а не з трьох
 * середніх. Тому траєкторія малюється — і малюється тут, чистою функцією, щоб
 * геометрію можна було перевірити без DOM.
 *
 * ## Що важливо в малюнку
 *
 * - **Пропуск не з'єднується лінією.** Пропуск означає атаку, тишу або зрив
 *   трекера; лінія через нього була б вигадкою про те, чого ніхто не міряв.
 * - **Вісь висоти в центах від першої точки**, а не в герцах: у центах око
 *   бачить інтервали, а не логарифми.
 * - **Фази малюються окремими відрізками**, щоб глісандо, стояння й пропуск
 *   читалися нарізно.
 */

export interface ChartPoint {
  x: number;
  y: number;
}

export interface ChartSegment {
  kind: OrnamentPhase['kind'];
  /** Точки ламаної; для пропуску — дві кінцеві, щоб намалювати розрив. */
  points: ChartPoint[];
}

export interface ChartBounds {
  minCents: number;
  maxCents: number;
  durationMs: number;
}

export interface TraceChart {
  width: number;
  height: number;
  bounds: ChartBounds;
  segments: ChartSegment[];
  /** Горизонтальні лінії для центової сітки. */
  gridLines: Array<{ cents: number; y: number }>;
}

const CENTS_PER_OCTAVE = 1200;

function centsFrom(firstHz: number, frequencyHz: number): number {
  return CENTS_PER_OCTAVE * Math.log2(frequencyHz / firstHz);
}

/**
 * Побудувати геометрію графіка.
 *
 * `width` і `height` — у тих самих одиницях, що й `viewBox` SVG, тобто довільні.
 */
export function buildTraceChart(
  points: readonly PitchTracePoint[],
  phases: readonly OrnamentPhase[],
  width = 720,
  height = 220,
): TraceChart {
  if (points.length === 0) {
    return {
      width,
      height,
      bounds: { minCents: 0, maxCents: 0, durationMs: 0 },
      segments: [],
      gridLines: [],
    };
  }
  if (!Number.isFinite(width) || width <= 0 || !Number.isFinite(height) || height <= 0) {
    throw new RangeError('Розміри графіка мусять бути додатними.');
  }

  const firstHz = points[0]!.frequencyHz;
  const startMs = points[0]!.timeMs;
  const endMs = points[points.length - 1]!.timeMs;
  const durationMs = Math.max(endMs - startMs, 1);

  const centsValues = points.map((point) => centsFrom(firstHz, point.frequencyHz));
  let minCents = Math.min(...centsValues);
  let maxCents = Math.max(...centsValues);
  // Плоска траєкторія має нульовий розмах: без запасу лінія лягла б на край.
  if (maxCents - minCents < 1) {
    minCents -= 0.5;
    maxCents += 0.5;
  }

  const toX = (timeMs: number) => ((timeMs - startMs) / durationMs) * width;
  const toY = (cents: number) =>
    height - ((cents - minCents) / (maxCents - minCents)) * height;

  const segments: ChartSegment[] = phases.length > 0
    ? phases.map((phase) => {
        const inside = points.filter(
          (point) => point.timeMs >= phase.startTimeMs && point.timeMs <= phase.endTimeMs,
        );
        const list = inside.length >= 2
          ? inside
          : [
              { timeMs: phase.startTimeMs, frequencyHz: phase.startFrequencyHz },
              { timeMs: phase.endTimeMs, frequencyHz: phase.endFrequencyHz },
            ];
        return {
          kind: phase.kind,
          points: list.map((point) => ({
            x: toX(point.timeMs),
            y: toY(centsFrom(firstHz, point.frequencyHz)),
          })),
        };
      })
    : [{
        kind: 'glide' as const,
        points: points.map((point, index) => ({ x: toX(point.timeMs), y: toY(centsValues[index]!) })),
      }];

  // Сітка кратна 50 центам — півтону: око читає її як «на скільки я з'їхав».
  const gridLines: Array<{ cents: number; y: number }> = [];
  const step = 50;
  const from = Math.ceil(minCents / step) * step;
  for (let cents = from; cents <= maxCents; cents += step) {
    gridLines.push({ cents, y: toY(cents) });
  }

  return {
    width,
    height,
    bounds: { minCents, maxCents, durationMs },
    segments,
    gridLines,
  };
}

/** Ламана у вигляді рядка `d` для SVG. */
export function segmentPath(points: readonly ChartPoint[]): string {
  if (points.length === 0) return '';
  return points
    .map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x.toFixed(1)},${point.y.toFixed(1)}`)
    .join(' ');
}
