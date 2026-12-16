import { describe, expect, it } from 'vitest';
import {
  MEASURED_SARON_BARUNG_S1_MODE_RATIOS,
  theoreticalFreeRectangularBarModeRatios,
} from '../scripts/octave-bar-modes';

describe('Carterette et al. (1993): free rectangular bar modes', () => {
  it('reproduces the five normalized theoretical mode ratios from Table 1', () => {
    const ratios = theoreticalFreeRectangularBarModeRatios();

    expect(ratios).toHaveLength(5);
    expect(ratios[0]).toBe(1);
    expect(ratios[1]).toBeCloseTo(2.76, 2);
    expect(ratios[2]).toBeCloseTo(5.40, 2);
    expect(ratios[3]).toBeCloseTo(8.93, 2);
    expect(ratios[4]).toBeCloseTo(13.34, 2);
  });

  it('keeps the measured extra near-fifth-harmonic mode distinct from Eq. (1)', () => {
    expect(MEASURED_SARON_BARUNG_S1_MODE_RATIOS.secondMode).toBe(2.89);
    expect(MEASURED_SARON_BARUNG_S1_MODE_RATIOS.additionalNearFifthHarmonic).toBe(4.96);
    expect(MEASURED_SARON_BARUNG_S1_MODE_RATIOS.thirdMode).toBe(5.6);
    expect(MEASURED_SARON_BARUNG_S1_MODE_RATIOS.fourthMode).toBe(9.13);
  });
});
