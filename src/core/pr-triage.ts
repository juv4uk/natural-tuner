/**
 * Triage rules for open pull requests.
 *
 * The repository carries dozens of open PRs, many of them competing attempts at the
 * same feature, and reading them one by one is how a queue stays at twenty. These
 * rules turn the facts GitHub already knows - age, mergeability, draft state, and
 * whether the files a PR touches already exist in main - into a short verdict a
 * human can act on.
 *
 * Nothing here decides for the owner: a "superseded" verdict means "check this
 * first", not "close it".
 */

export interface PullRequestFacts {
  number: number;
  title: string;
  /** ISO timestamp of the last update. */
  updatedAt: string;
  mergeable: 'MERGEABLE' | 'CONFLICTING' | 'UNKNOWN';
  isDraft: boolean;
  /** Paths the PR changes. */
  files: string[];
  /** Paths that already exist in the base branch. */
  filesPresentInBase: string[];
}

export interface TriageVerdict {
  number: number;
  /** Short label a human can sort by. */
  label: 'abandoned?' | 'conflicting' | 'draft' | 'stale' | 'active';
  /** One line explaining the label, with the numbers behind it. */
  reason: string;
  /** Share of the PR's files that already exist in the base branch, 0..1. */
  overlapWithBase: number;
  /**
   * How many of the PR's files are new to the base branch. Zero means the PR only
   * modifies existing files - normal for a fix, so it proves nothing on its own.
   */
  newFiles: number;
  /** Days since the last update. */
  ageDays: number;
}

export interface TriageOptions {
  /** A PR untouched for this many days is stale. Default 2. */
  staleAfterDays?: number;
  /** "Now" in milliseconds; injectable so tests do not depend on the clock. */
  nowMs?: number;
}

/**
 * Classify one pull request.
 *
 * Order matters: a PR whose every file already exists in the base branch is worth a
 * look before anything else, because its work may be done twice. A conflicting PR
 * is next, because it cannot merge as it stands. Drafts are the author's business.
 */
export function triagePullRequest(
  facts: PullRequestFacts,
  options: TriageOptions = {},
): TriageVerdict {
  const staleAfterDays = options.staleAfterDays ?? 2;
  const nowMs = options.nowMs ?? Date.parse(facts.updatedAt);

  const updatedMs = Date.parse(facts.updatedAt);
  const ageDays = Number.isFinite(updatedMs)
    ? Math.max(0, (nowMs - updatedMs) / 86_400_000)
    : 0;

  const fileCount = facts.files.length;
  const overlapWithBase = fileCount === 0 ? 0 : facts.filesPresentInBase.length / fileCount;

  const newFiles = fileCount - facts.filesPresentInBase.length;

  const verdict = (label: TriageVerdict['label'], reason: string): TriageVerdict => ({
    number: facts.number,
    label,
    reason,
    overlapWithBase,
    newFiles,
    ageDays,
  });

  // A PR that conflicts AND has gone quiet is the one nobody is coming back to.
  // "Every file already exists in the base branch" is NOT evidence of anything:
  // a fix touches existing files by definition. That rule looked useful and was
  // wrong - it flagged twelve of twenty-two PRs, including plainly unfinished work.
  if (facts.mergeable === 'CONFLICTING' && ageDays > staleAfterDays) {
    return verdict(
      'abandoned?',
      `конфліктує і не оновлювався ${ageDays.toFixed(0)} дн.; нових файлів: ${newFiles}`,
    );
  }

  if (facts.mergeable === 'CONFLICTING') {
    return verdict('conflicting', `конфліктує з базовою гілкою; нових файлів: ${newFiles}`);
  }

  if (facts.isDraft) {
    return verdict('draft', 'чернетка — рішення автора, не варто чіпати');
  }

  if (ageDays > staleAfterDays) {
    return verdict('stale', `не оновлювався ${ageDays.toFixed(0)} дн.`);
  }

  return verdict('active', `оновлений ${ageDays.toFixed(1)} дн. тому`);
}

/** Sort verdicts so the ones worth acting on come first. */
export function orderForReview(verdicts: TriageVerdict[]): TriageVerdict[] {
  const weight: Record<TriageVerdict['label'], number> = {
    'abandoned?': 0,
    conflicting: 1,
    stale: 2,
    draft: 3,
    active: 4,
  };
  return [...verdicts].sort(
    (a, b) => weight[a.label] - weight[b.label] || b.overlapWithBase - a.overlapWithBase,
  );
}
