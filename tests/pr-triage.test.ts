import { describe, expect, it } from 'vitest';
import {
  orderForReview,
  pathsFromCompleteGitTree,
  triagePullRequest,
  type PullRequestFacts,
} from '../src/core/pr-triage';

const NOW = Date.parse('2026-12-04T00:00:00Z');

function facts(overrides: Partial<PullRequestFacts> = {}): PullRequestFacts {
  return {
    number: 1,
    title: 'test',
    updatedAt: '2026-12-03T23:00:00Z',
    mergeable: 'MERGEABLE',
    isDraft: false,
    files: ['src/main.ts'],
    filesPresentInMain: [],
    ...overrides,
  };
}

describe('pull request triage', () => {
  it('does NOT call a PR superseded just because its files exist in the base branch', () => {
    // A fix touches existing files by definition. The first version of this rule
    // flagged twelve of twenty-two open PRs, including plainly unfinished work -
    // a green-looking report that proved nothing.
    const verdict = triagePullRequest(
      facts({ files: ['a.ts', 'b.ts'], filesPresentInMain: ['a.ts', 'b.ts'] }),
      { nowMs: NOW },
    );
    expect(verdict.label).toBe('active');
    expect(verdict.newFilesInMain).toBe(0);
  });

  it('counts the files a PR actually adds', () => {
    const verdict = triagePullRequest(
      facts({ files: ['a.ts', 'b.ts'], filesPresentInMain: ['a.ts'] }),
      { nowMs: NOW },
    );
    expect(verdict.newFilesInMain).toBe(1);
    expect(verdict.overlapWithMain).toBe(0.5);
  });

  it('rejects a truncated Git tree instead of trusting partial file inventory', () => {
    expect(() => pathsFromCompleteGitTree({
      truncated: true,
      tree: [{ path: 'src/main.ts' }],
    })).toThrow(/truncated/i);
  });

  it('rejects a malformed Git tree response without a tree array', () => {
    expect(() => pathsFromCompleteGitTree({ truncated: false })).toThrow(/tree array/i);
  });

  it('extracts paths from a complete Git tree', () => {
    expect(pathsFromCompleteGitTree({
      truncated: false,
      tree: [{ path: 'src/main.ts' }, {}, { path: 'README.md' }],
    })).toEqual(['src/main.ts', 'README.md']);
  });

  it('flags a PR that conflicts and has gone quiet as abandoned', () => {
    const verdict = triagePullRequest(
      facts({ mergeable: 'CONFLICTING', updatedAt: '2026-11-30T00:00:00Z' }),
      { nowMs: NOW, staleAfterDays: 2 },
    );
    expect(verdict.label).toBe('abandoned?');
  });

  it('does not call a fresh conflict abandoned', () => {
    const verdict = triagePullRequest(facts({ mergeable: 'CONFLICTING' }), { nowMs: NOW });
    expect(verdict.label).toBe('conflicting');
  });

  it('puts a conflict ahead of a draft, because it cannot merge at all', () => {
    const verdict = triagePullRequest(
      facts({ mergeable: 'CONFLICTING', isDraft: true }),
      { nowMs: NOW },
    );
    expect(verdict.label).toBe('conflicting');
  });

  it('leaves drafts to their author', () => {
    expect(triagePullRequest(facts({ isDraft: true }), { nowMs: NOW }).label).toBe('draft');
  });

  it('calls a quiet PR stale after the threshold', () => {
    const verdict = triagePullRequest(
      facts({ updatedAt: '2026-11-30T00:00:00Z' }),
      { nowMs: NOW, staleAfterDays: 2 },
    );
    expect(verdict.label).toBe('stale');
    expect(verdict.ageDays).toBeCloseTo(4, 0);
  });

  it('calls a recently touched PR active', () => {
    expect(triagePullRequest(facts(), { nowMs: NOW }).label).toBe('active');
  });

  it('survives a bad timestamp instead of returning NaN days', () => {
    const verdict = triagePullRequest(facts({ updatedAt: 'not a date' }), { nowMs: NOW });
    expect(Number.isFinite(verdict.ageDays)).toBe(true);
  });

  it('handles a PR with no files without dividing by zero', () => {
    const verdict = triagePullRequest(facts({ files: [] }), { nowMs: NOW });
    expect(verdict.overlapWithMain).toBe(0);
    expect(verdict.label).toBe('active');
  });

  it('orders the queue by what is worth looking at first', () => {
    const ordered = orderForReview([
      triagePullRequest(facts({ number: 1 }), { nowMs: NOW }),
      triagePullRequest(
        facts({ number: 2, mergeable: 'CONFLICTING', updatedAt: '2026-11-29T00:00:00Z' }),
        { nowMs: NOW },
      ),
      triagePullRequest(facts({ number: 3, mergeable: 'CONFLICTING' }), { nowMs: NOW }),
    ]);
    expect(ordered.map((v) => v.label)).toEqual(['abandoned?', 'conflicting', 'active']);
  });
});
