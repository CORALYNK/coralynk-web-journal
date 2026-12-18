// Bundles each test/*.test.ts for Node with esbuild and runs them with the built-in runner.
import * as esbuild from 'esbuild';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const tests = readdirSync('test').filter((f) => f.endsWith('.test.ts'));
const out = mkdtempSync(join(tmpdir(), 'journal-tests-'));
try {
  await esbuild.build({
    entryPoints: tests.map((f) => join('test', f)),
    bundle: true,
    platform: 'node',
    format: 'esm',
    outdir: out,
    outExtension: { '.js': '.mjs' },
    // Tests never decode images or fonts.
    loader: { '.json': 'json', '.webp': 'empty', '.woff2': 'empty', '.svg': 'empty' },
    logLevel: 'warning',
  });
  const files = readdirSync(out).map((f) => join(out, f));
  const result = spawnSync(process.execPath, ['--test', ...files], { stdio: 'inherit' });
  process.exitCode = result.status ?? 1;
} finally {
  rmSync(out, { recursive: true, force: true });
}
