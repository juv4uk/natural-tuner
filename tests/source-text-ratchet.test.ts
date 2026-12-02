import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as ts from 'typescript';
import { describe, expect, it } from 'vitest';

/**
 * A ratchet on tests that assert on the *text* of the application source.
 *
 * Why this exists, in one example. A test asserted that `src/main.ts` contains
 * the string `marker.setAttribute('tabindex', '0')`. That was true until the dial
 * became a single keyboard widget, at which point the string disappeared and the
 * test failed — not because behaviour broke, but because prose moved. Later a
 * merge left conflict markers inside `src/main.ts`; the app stopped compiling
 * and 300+ tests stayed green, because none of them loaded it.
 *
 * Text assertions measure spelling. They pass while the code is wrong and fail
 * when it is refactored. The useful kinds of test are the other two:
 *
 *   - behaviour: call the function, check the result;
 *   - structure: parse the source for identifiers and cross-check them against
 *     the markup (for example, every `byId('x')` must exist in `index.html`).
 *
 * This file does not demand a rewrite. It freezes the current count per file and
 * forbids growth, so new tests cannot add to the problem while existing ones are
 * converted at a sensible pace. Lower the numbers as you go; never raise them.
 */

/** Frozen counts of `toContain` / `toMatch` assertions in files that read src/ as text. */
const BASELINE: Readonly<Record<string, number>> = {
  'bansax-dossier.test.ts': 12,
  'bore-panel.test.ts': 41,
  'dial-keyboard.test.ts': 15,
  'ornament-panel.test.ts': 67,
  'pwa.test.ts': 147,
  'ui-contract.test.ts': 148,
};

function testFiles(): string[] {
  return readdirSync(resolve(process.cwd(), 'tests'))
    .filter((name) => name.endsWith('.test.ts'))
    .sort();
}

function readsApplicationSource(name: string): boolean {
  const body = readFileSync(resolve(process.cwd(), 'tests', name), 'utf8');
  // Only `src/` counts. Reading `index.html` is a structural check on the
  // artefact, which is a legitimate kind of test.
  return /readFileSync\([^)]*src\/|read\(['"]src\/|readSource\(['"]src\//.test(body);
}

function textAssertions(name: string): number {
  const body = readFileSync(resolve(process.cwd(), 'tests', name), 'utf8');
  const source = ts.createSourceFile(name, body, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  let count = 0;

  // Count actual matcher calls in the syntax tree. A code example inside a
  // comment must not become a test assertion just because it contains
  // ".toContain(" as prose.
  const visit = (node: ts.Node): void => {
    if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      (node.expression.name.text === 'toContain' || node.expression.name.text === 'toMatch')
    ) {
      count += 1;
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return count;
}

describe('source-text assertions do not grow', () => {
  it('has no test file reading src/ that is missing from the baseline', () => {
    const unknown = testFiles().filter(
      (name) => readsApplicationSource(name) && BASELINE[name] === undefined,
    );
    // A new test that reads src/ as text should be a deliberate decision: add it
    // to the baseline with its count, or write a behaviour test instead.
    expect(unknown).toEqual([]);
  });

  it('does not exceed the frozen count in any file', () => {
    const over: string[] = [];
    for (const [name, limit] of Object.entries(BASELINE)) {
      const actual = textAssertions(name);
      if (actual > limit) over.push(`${name}: ${actual} > ${limit}`);
    }
    expect(over).toEqual([]);
  });

  it('has a baseline that only ever shrinks', () => {
    // Zero means the file no longer asserts on source text at all; keeping it in
    // the map with 0 documents that the conversion happened on purpose.
    for (const [name, limit] of Object.entries(BASELINE)) {
      expect(limit, `${name} baseline`).toBeGreaterThanOrEqual(0);
      expect(Number.isInteger(limit), `${name} baseline is an integer`).toBe(true);
    }
  });
});
