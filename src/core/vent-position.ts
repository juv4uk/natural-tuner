/**
 * Where a side hole can act as a register vent, and where it cannot.
 *
 * A closed-open tube carries odd modes only. Pressure along the axis follows
 * cos(nπx/2L), so a hole at x releases energy from mode n in proportion to that
 * value squared. Whether the hole switches register or merely spoils the note is
 * decided by the RATIO of those losses, not by the hole's size: a bigger hole
 * multiplies every mode's loss by the same number, leaving the ratio untouched.
 */

export interface VentSelectivity {
  /** Position as a fraction of the sounding length, 0 at the reed, 1 at the open end. */
  positionRatio: number;
  /** Energy loss of the fundamental, 0..1 (cos² of the pressure there). */
  fundamentalLoss: number;
  /** Energy loss of the third mode, 0..1. */
  thirdModeLoss: number;
  /**
   * fundamentalLoss / thirdModeLoss. Infinite when the third mode has a node at the
   * hole. 1 means both are spoiled equally and no diameter can help.
   */
  selectivity: number;
}

/**
 * Energy loss of mode `mode` at a hole placed `positionRatio` along the tube.
 * `mode` must be odd: a closed-open tube supports 1, 3, 5, ...
 */
export function modeDampingAt(positionRatio: number, mode: number): number {
  if (!Number.isFinite(positionRatio) || positionRatio <= 0 || positionRatio >= 1) {
    throw new RangeError('Позиція мусить бути в межах (0, 1) від довжини, що звучить.');
  }
  if (!Number.isInteger(mode) || mode <= 0 || mode % 2 === 0) {
    throw new RangeError('Мода закрито-відкритої труби мусить бути непарним цілим.');
  }
  return Math.cos((mode * Math.PI * positionRatio) / 2) ** 2;
}

/**
 * Compare the damage a hole does to the fundamental and to the third mode.
 *
 * At half the length the two are equal - that is why an octave hole there cannot be
 * made to work by drilling it larger, and why the clarinet puts its register vent a
 * third of the way along, where the third mode has a node.
 */
export function ventSelectivity(positionRatio: number): VentSelectivity {
  const fundamentalLoss = modeDampingAt(positionRatio, 1);
  const thirdModeLoss = modeDampingAt(positionRatio, 3);
  return {
    positionRatio,
    fundamentalLoss,
    thirdModeLoss,
    selectivity: thirdModeLoss < 1e-12 ? Number.POSITIVE_INFINITY : fundamentalLoss / thirdModeLoss,
  };
}

/**
 * The best position for a hole meant to switch to the third mode: as far from the
 * reed as possible while the third mode still has a node there.
 */
export function bestRegisterVentPosition(): number {
  return 1 / 3;
}

export interface HoleOnAxis {
  label: string;
  /** Distance from the reed plane, mm. */
  fromReedMm: number;
  /** Hole diameter, mm. Defaults to 8 when the caller does not know it. */
  diameterMm?: number;
}

export interface HoleClash {
  first: string;
  second: string;
  /** Distance between hole centres, mm. */
  gapMm: number;
  /** Distance between hole edges, mm. Negative means the holes overlap. */
  edgeGapMm: number;
}

/**
 * Which holes sit too close together on the axis.
 *
 * Two side holes close together do not behave as two independent holes: each
 * shortens the other's effective length, so the pitches drift from what the single
 * -hole model predicted. On opposite sides of the pipe they are mechanically
 * possible, which is exactly why the clash has to be computed rather than felt.
 */
export function holeClashes(holes: HoleOnAxis[], minEdgeGapMm = 5): HoleClash[] {
  const sorted = [...holes]
    .filter((hole) => Number.isFinite(hole.fromReedMm))
    .sort((a, b) => a.fromReedMm - b.fromReedMm);

  const clashes: HoleClash[] = [];
  for (let i = 1; i < sorted.length; i += 1) {
    const previous = sorted[i - 1];
    const current = sorted[i];
    const gapMm = Math.abs(current.fromReedMm - previous.fromReedMm);
    const radiusSum = ((previous.diameterMm ?? 8) + (current.diameterMm ?? 8)) / 2;
    const edgeGapMm = gapMm - radiusSum;
    if (edgeGapMm < minEdgeGapMm) {
      clashes.push({
        first: previous.label,
        second: current.label,
        gapMm,
        edgeGapMm,
      });
    }
  }
  return clashes;
}
