import {
  BANSAX_MODES,
  summarizeBansaxTrials,
  type BansaxModeSummary,
  type BansaxTrial,
} from './bansax-experiment';

export type BansaxComparisonStatus =
  | 'ready'
  | 'incomplete'
  | 'no-baseline'
  | 'ambiguous-baseline'
  | 'no-frequency';

export interface BansaxFactorComparison {
  mode: BansaxModeSummary['mode'];
  factor: BansaxModeSummary['factor'];
  factorValue: string;
  baseline: BansaxModeSummary | null;
  baselineCandidateCount: number;
  changed: BansaxModeSummary;
  deltaHz: number | null;
  deltaCents: number | null;
  status: BansaxComparisonStatus;
}

/**
 * Compare every non-baseline group with the single baseline group in the same
 * playing mode. A missing or duplicated baseline is reported, never guessed.
 *
 * The comparison is descriptive: it does not estimate statistical significance
 * or claim that the changed factor alone caused the observed difference.
 */
export function compareBansaxFactorGroups(
  trials: readonly BansaxTrial[],
): BansaxFactorComparison[] {
  const summaries = summarizeBansaxTrials(trials);
  const comparisons: BansaxFactorComparison[] = [];

  for (const mode of BANSAX_MODES) {
    const modeGroups = summaries.filter((summary) => summary.mode === mode);
    const baselines = modeGroups.filter((summary) => summary.factor === 'baseline');
    const baseline = baselines.length === 1 ? baselines[0]! : null;

    for (const changed of modeGroups.filter((summary) => summary.factor !== 'baseline')) {
      let status: BansaxComparisonStatus;
      let deltaHz: number | null = null;
      let deltaCents: number | null = null;

      if (baselines.length === 0) {
        status = 'no-baseline';
      } else if (baselines.length > 1) {
        status = 'ambiguous-baseline';
      } else if (baseline?.medianHz === null || baseline?.medianHz === undefined ||
          changed.medianHz === null) {
        status = 'no-frequency';
      } else {
        deltaHz = changed.medianHz - baseline.medianHz;
        deltaCents = 1200 * Math.log2(changed.medianHz / baseline.medianHz);
        status = baseline.frequencyCount >= 3 && changed.frequencyCount >= 3
          ? 'ready'
          : 'incomplete';
      }

      comparisons.push({
        mode,
        factor: changed.factor,
        factorValue: changed.factorValue,
        baseline,
        baselineCandidateCount: baselines.length,
        changed,
        deltaHz,
        deltaCents,
        status,
      });
    }
  }

  return comparisons;
}
