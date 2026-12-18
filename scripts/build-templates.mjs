// Writes templates/: the base blank pages at the page sheet's own resolution (1400 x 2000), for
// designing page images in any editor, and guide overlays that mark where an image goes.
//
//   node scripts/build-templates.mjs     (needs ImageMagick 6 `convert`)
//
// The page drawing mirrors src/book/painter.ts (dot grid, sparkles, spine shadow) and the
// writing area comes from layout.json. Keep the constants below in sync with the painter.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const W = 1400;
const H = 2000;
const layout = JSON.parse(readFileSync('assets/source/layout.json', 'utf8'));
const SHEET_W_UNITS = layout.sheet.w * ((1500 * layout.bookBody.width) / layout.bookBody.height);
const k = W / SHEET_W_UNITS; // template pixels per book unit

// painter.ts
const DOT_COLUMNS = 26;
const DOT_RADIUS = 1.7 * k;
const DOT_COLOR = 'rgba(150,128,122,0.45)';
const SPARKLES = { width: 0.065, y: 0.032, xFront: 0.085, xBack: 0.06 };
// SPINE_SHADOW: alpha 0.20 at the spine, 0.06 at 30% of its width, 0 at the end.
const GUTTER_WIDTH = 0.12;

const tmp = mkdtempSync(join(tmpdir(), 'journal-templates-'));
const out = 'templates';
mkdirSync(out, { recursive: true });
const im = (...args) => execFileSync('convert', args, { stdio: 'inherit' });

try {
  // Dot grid, drawn as in paintSheet.
  const spacing = W / DOT_COLUMNS;
  const rows = Math.floor(H / spacing);
  const x0 = (W - (DOT_COLUMNS - 1) * spacing) / 2;
  const y0 = (H - (rows - 1) * spacing) / 2;
  let mvg = `fill ${DOT_COLOR}\n`;
  for (let r = 1; r < rows - 1; r++) {
    for (let c = 1; c < DOT_COLUMNS - 1; c++) {
      const x = x0 + c * spacing;
      const y = y0 + r * spacing;
      mvg += `circle ${x.toFixed(2)},${y.toFixed(2)} ${(x + DOT_RADIUS).toFixed(2)},${y.toFixed(2)}\n`;
    }
  }
  // Inline: ImageMagick's default policy refuses `@file` arguments.
  im('-size', `${W}x${H}`, 'xc:none', '-draw', mvg, join(tmp, 'dots.png'));

  // Spine shadow with the spine on the left; flopped for left-hand pages.
  const gw = Math.round(GUTTER_WIDTH * W);
  im(
    // u is 1 at the spine (left) and 0 at the far end.
    '-size', `${H}x${gw}`, 'gradient:white-black', '-rotate', '-90',
    '-fx', 'u<0.7 ? 0.06*(u/0.7) : 0.06 + 0.14*((u-0.7)/0.3)',
    join(tmp, 'gutter-a.png'),
  );
  im('-size', `${gw}x${H}`, 'xc:rgb(70,40,60)', join(tmp, 'gutter-a.png'), '-alpha', 'off', '-compose', 'CopyOpacity', '-composite', '-background', 'none', '-gravity', 'west', '-extent', `${W}x${H}`, join(tmp, 'gutter-front.png'));

  const sw = Math.round(SPARKLES.width * W);
  im('-background', 'none', '-density', '300', 'assets/drawn/sparkles.svg', '-resize', `${sw}x`, join(tmp, 'sparkles.png'));

  for (const side of ['right', 'left']) {
    const back = side === 'left';
    const sheet = ['assets/source/page-sheet.png', ...(back ? ['-flop'] : [])];
    const gutter = [join(tmp, 'gutter-front.png'), ...(back ? ['-flop'] : [])];
    const sx = Math.round((back ? SPARKLES.xBack : SPARKLES.xFront) * W);
    const sy = Math.round(SPARKLES.y * H);
    // Plain: sheet and spine shadow, clipped to the sheet.
    im('(', ...sheet, ')', '(', ...gutter, ')', '-compose', 'Atop', '-composite', join(out, `page-${side}-plain.png`));
    // Dotted: dot grid and sparkles too.
    im(
      '(', ...sheet, ')',
      join(tmp, 'dots.png'), '-compose', 'Atop', '-composite',
      join(tmp, 'sparkles.png'), '-geometry', `+${sx}+${sy}`, '-compose', 'Atop', '-composite',
      '(', ...gutter, ')', '-geometry', '+0+0', '-compose', 'Atop', '-composite',
      join(out, `page-${side}.png`),
    );

    // Guides: the writing area (where area="writing" images go) and the spine side.
    const wa = layout.writingArea;
    const ww = Math.round(wa.w * W);
    const wh = Math.round(wa.h * H);
    const wx = back ? W - Math.round(wa.x * W) - ww : Math.round(wa.x * W);
    const wy = Math.round(wa.y * H);
    const spineX = back ? W - 4 : 0;
    const label = `area="writing": ${ww} x ${wh} px at ${wx}, ${wy}`;
    im(
      '-size', `${W}x${H}`, 'xc:none',
      '-fill', 'rgba(251,108,116,0.10)', '-stroke', 'none', '-draw', `rectangle ${spineX},0 ${spineX + 4},${H}`,
      '-fill', 'none', '-stroke', '#FB6C74', '-strokewidth', '3',
      '-draw', `stroke-dasharray 18 12 rectangle ${wx},${wy} ${wx + ww - 1},${wy + wh - 1}`,
      '-stroke', 'none', '-fill', '#FB6C74', '-font', 'assets/source/Monda-Regular.ttf', '-pointsize', '30',
      '-draw', `text ${wx + 40},${Math.round(H * 0.47)} '${label}'`,
      '-draw', `text ${wx + 40},${Math.round(H * 0.47) + 44} 'area="sheet": the whole page, ${W} x ${H} px'`,
      '-gravity', back ? 'east' : 'west',
      '-draw', `rotate 0 text 12,0 '${back ? 'lomo >' : '< lomo'}'`,
      join(out, `guides-${side}.png`),
    );
  }
  console.log(`templates written to ${out}/`);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
