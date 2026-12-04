import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const sourceRoot = fileURLToPath(new URL('../src/', import.meta.url));

function sourceFiles(directory: string): string[] {
  const files: string[] = [];

  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const absolutePath = join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...sourceFiles(absolutePath));
    } else if (/\\.(?:ts|js)$/u.test(entry.name)) {
      files.push(absolutePath);
    }
  }

  return files;
}

describe('older WebView runtime compatibility', () => {
  it('does not depend on Array.prototype.at in shipped application source', () => {
    const unsupportedCalls = sourceFiles(sourceRoot).flatMap((path) => {
      const lines = readFileSync(path, 'utf8').split(/\\r?\\n/u);
      return lines.flatMap((line, index) =>
        /\\.at\\s*\\(/u.test(line)
          ? [`${relative(sourceRoot, path)}:${index + 1}`]
          : [],
      );
    });

    expect(unsupportedCalls).toEqual([]);
  });
});
