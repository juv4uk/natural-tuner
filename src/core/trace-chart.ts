import type { OrnamentPhase, PitchTracePoint } from './ornament';
import type { PitchContourComponents } from './pitch-contour-components';

/**
 * Геометрія графіка траєкторії висоти.
 *
 * Пропуск не з'єднується лінією: він може означати атаку, тишу або зрив
 * трекера. CPN-смуги використовують фактичні P05/P95, а не симетричне
 * наближення навколо медіани; STA маркери позначають виміряні повороти.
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

export interface ChartConstantPitchNote {
  startX: number;
  endX: number;
  medianY: number;
  p05Y: number;
  p95Y: number;
  p05Cents: number;
  p95Cents: number;
}

export interface ChartStationaryPoint {
  x: number;
  y: number;
  extremum: 'maximum' | 'minimum';
  prominenceCents: number;
}

export interface ChartBounds {
  minCents: number;
  maxCents: number;
  durationMs: number;
}

export interface TraceChartOptions {
  width?: number;
  height?: number;
  /** Already-computed CPN/STA results; pass one object to both phrase and chart. */
  components?: PitchContourComponents;
}

export interface TraceChart {
  width: number;
  height: number;
  bounds: ChartBounds;
  segments: ChartSegment[];
  constantPitchNotes: ChartConstantPitchNote[];
  stationaryPoints: ChartStationaryPoint[];
  /** Горизонтальні лінії для центової сітки. */
  gridLines: Array<{ cents: number; y: number }>;
}

const CENTS_PER_OCTAVE = 1200;

function centsFrom(firstHz: number, frequencyHz: number): number {
  return CENTS_PER_OCTAVE * Math.log2(frequencyHz / firstHz);
}

/** Побудувати геометрію графіка без DOM. */
export function buildTraceChart(
  points: readonly PitchTracePoint[],
  phases: readonly OrnamentPhase[],
  options: TraceChartOptions = {},
): TraceChart {
  const width = options.width ?? 720;
  const height = options.height ?? 220;

  if (points.length === 0) {
    return {
      width,
      height,
      bounds: { minCents: 0, maxCents: 0, durationMs: 0 },
      segments: [],
      constantPitchNotes: [],
      stationaryPoints: [],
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

  const constantPitchNotes: ChartConstantPitchNote[] =
    (options.components?.constantPitchNotes ?? []).map((note) => ({
      startX: toX(note.startTimeMs),
      endX: toX(note.endTimeMs),
      medianY: toY(note.medianCents),
      p05Y: toY(note.p05Cents),
      p95Y: toY(note.p95Cents),
      p05Cents: note.p05Cents,
      p95Cents: note.p95Cents,
    }));

  const stationaryPoints: ChartStationaryPoint[] =
    (options.components?.stationaryPoints ?? []).map((point) => ({
      x: toX(point.timeMs),
      y: toY(centsFrom(firstHz, point.frequencyHz)),
      extremum: point.extremum,
      prominenceCents: point.prominenceCents,
    }));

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
    constantPitchNotes,
    stationaryPoints,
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
