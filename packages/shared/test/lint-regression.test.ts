import { afterEach, describe, expect, it } from 'vitest';
import { ESLint } from 'eslint';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const fixturesDir = join(__dirname, '__lint_test__');

function writeFixture(name: string, content: string): string {
  mkdirSync(fixturesDir, { recursive: true });
  const filePath = join(fixturesDir, name);
  writeFileSync(filePath, content);
  return filePath;
}

afterEach(() => {
  if (existsSync(fixturesDir)) rmSync(fixturesDir, { recursive: true });
});

async function ruleIds(filePath: string): Promise<(string | null)[]> {
  const results = await new ESLint().lintFiles([filePath]);
  return results.flatMap((r) => r.messages.map((m) => m.ruleId));
}

// Same cold-start allowance as the engine lint regression test.
describe('shared purity lint regression (B-160)', { timeout: 30_000 }, () => {
  it('rejects Math.random', async () => {
    const ids = await ruleIds(writeFixture('random.ts', 'export const r = Math.random();\n'));
    expect(ids).toContain('no-restricted-properties');
  });

  it('rejects Date.now', async () => {
    const ids = await ruleIds(writeFixture('now.ts', 'export const t = Date.now();\n'));
    expect(ids).toContain('no-restricted-properties');
  });
});
