// Bundles src/index.ts into one file per format. Images and fonts are inlined as data URLs,
// so the bundle has no runtime requests and can be copied into any page as-is.
//
//   node scripts/build.mjs           build dist/
//   node scripts/build.mjs --serve   rebuild on change; demo on http://localhost:5173/demo/
import * as esbuild from 'esbuild';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync } from 'node:fs';

const serve = process.argv.includes('--serve');

const common = {
  entryPoints: ['src/index.ts'],
  bundle: true,
  minify: !serve,
  sourcemap: serve ? 'inline' : false,
  target: ['es2020', 'chrome90', 'firefox90', 'safari15'],
  loader: { '.webp': 'dataurl', '.woff2': 'dataurl', '.svg': 'dataurl', '.json': 'json' },
  legalComments: 'none',
  logLevel: 'info',
};

const formats = [
  { format: 'esm', outfile: 'dist/coralynk-journal.js' },
  // Classic <script> tag; also registers the element.
  { format: 'iife', outfile: 'dist/coralynk-journal.iife.js', globalName: 'CoralynkJournal' },
];

if (serve) {
  const ctx = await esbuild.context({ ...common, format: 'esm', outfile: 'dist/coralynk-journal.js' });
  await ctx.watch();
  const { port } = await ctx.serve({ servedir: '.', port: 5173 });
  console.log(`demo on http://localhost:${port}/demo/`);
} else {
  for (const f of formats) await esbuild.build({ ...common, ...f });
  execFileSync('npx', ['tsc', '-p', 'tsconfig.json'], { stdio: 'inherit' });
  mkdirSync('dist/licenses', { recursive: true });
  cpSync('assets/source/LavishlyYours-OFL.txt', 'dist/licenses/LavishlyYours-OFL.txt');
  cpSync('assets/source/Monda-OFL.txt', 'dist/licenses/Monda-OFL.txt');
}
