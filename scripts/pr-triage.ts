/**
 * Sorts the open pull requests by what is worth looking at first.
 *
 *   npx vite-node scripts/pr-triage.ts
 *
 * Reads facts from the GitHub CLI and prints a short queue: which PRs may already be
 * done in main, which cannot merge, which have gone quiet. It closes nothing - the
 * decision stays with the owner.
 */
import { execFileSync } from 'node:child_process';
import {
  orderForReview,
  pathsFromCompleteGitTree,
  triagePullRequest,
  type GitTreeResponse,
  type PullRequestFacts,
} from '../src/core/pr-triage';

const gh = (args: string[]): string => execFileSync('gh', args, { encoding: 'utf8' });

// gh api needs the full repository path here: the shorthand resolves only when the
// working directory already points at the repository.
const repo = gh(['repo', 'view', '--json', 'nameWithOwner', '--jq', '.nameWithOwner']).trim();
const mainTree = JSON.parse(
  gh(['api', `repos/${repo}/git/trees/main?recursive=1`]),
) as GitTreeResponse;
const mainFiles = new Set(pathsFromCompleteGitTree(mainTree));

const list = JSON.parse(
  gh([
    'pr',
    'list',
    '--state',
    'open',
    '--limit',
    '100',
    '--json',
    'number,title,updatedAt,mergeable,isDraft,files',
  ]),
) as {
  number: number;
  title: string;
  updatedAt: string;
  mergeable: PullRequestFacts['mergeable'];
  isDraft: boolean;
  files: { path: string }[];
}[];

const facts: PullRequestFacts[] = list.map((pr) => {
  const files = pr.files.map((f) => f.path);
  return {
    number: pr.number,
    title: pr.title,
    updatedAt: pr.updatedAt,
    mergeable: pr.mergeable,
    isDraft: pr.isDraft,
    files,
    filesPresentInMain: files.filter((path) => mainFiles.has(path)),
  };
});

const verdicts = orderForReview(facts.map((f) => triagePullRequest(f, { nowMs: Date.now() })));

console.log(`${facts.length} відкритих PR · ${mainFiles.size} файлів у main (метрики порівнюються саме з main)\n`);
for (const verdict of verdicts) {
  const pr = facts.find((f) => f.number === verdict.number)!;
  console.log(
    `#${String(verdict.number).padEnd(4)} ${verdict.label.padEnd(12)} ${verdict.reason}\n` +
      `      ${pr.title.slice(0, 70)}`,
  );
}
