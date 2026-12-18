/**
 * Paints each face of the book onto a 2D canvas, which the renderer uploads as a texture.
 *
 * Faces are painted in book units scaled by `scale`. Back faces are painted as seen on the
 * left: the sheet image is mirrored so its square spine edge is on the right, and the margins
 * and gutter shadow follow; text and artwork are never mirrored.
 */
import { HAND_FONT, SANS_FONT, type Images } from '../assets';
import { isBackFace, type Block, type Book, type PageImage } from './content';
import { BODY, COVER, COVER_TOP, SHEET, WRITING_AREA, type Rect, type Size } from './geometry';

/** The app's spine shadow (`SPINE_SHADOW` in coralynk-app `book/bookAssets.ts`). */
const SPINE_SHADOW = {
  widthFraction: 0.12,
  colors: ['rgba(70, 40, 60, 0.20)', 'rgba(70, 40, 60, 0.06)', 'rgba(70, 40, 60, 0)'],
  positions: [0, 0.3, 1],
};

const INK = '#4a3a78';
const INK_SOFT = '#8a78ad';
/** Dot grid like the printed pages in journal.png: 26 columns across the sheet. */
const DOT_COLUMNS = 26;
const DOT_SPACING = SHEET.width / DOT_COLUMNS;
const DOT_COLOR = 'rgba(150, 128, 122, 0.45)';
const DOT_RADIUS = 1.7;

/** Loaded authored images by source, or `null` while one is loading or failed. */
export type AuthoredImages = (src: string) => HTMLImageElement | null;

export function faceSize(book: Book, id: string): Size {
  const face = book.faces.get(id);
  if (face === undefined) throw new Error(`unknown face ${id}`);
  if (face.kind === 'image') return face.image === 'bookBody' ? BODY : COVER;
  if (face.kind === 'endpaper') return COVER;
  return SHEET;
}

export function paintFace(book: Book, id: string, images: Images, authored: AuthoredImages, scale: number): HTMLCanvasElement {
  const face = book.faces.get(id)!;
  const size = faceSize(book, id);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(size.width * scale));
  canvas.height = Math.max(1, Math.round(size.height * scale));
  const ctx = canvas.getContext('2d');
  if (ctx === null) return canvas;
  ctx.scale(canvas.width / size.width, canvas.height / size.height);
  ctx.imageSmoothingQuality = 'high';
  const back = isBackFace(book, id);

  switch (face.kind) {
    case 'image':
      ctx.drawImage(images[face.image], 0, 0, size.width, size.height);
      break;
    case 'endpaper':
      paintEndpaper(ctx, images, face.end, back);
      break;
    case 'title-page':
      paintSheet(ctx, images, back, { grid: false });
      paintTitlePage(ctx, images);
      paintGutter(ctx, SHEET, back);
      break;
    case 'page':
      paintSheet(ctx, images, back, { grid: true });
      paintSparkles(ctx, images, back);
      if (face.decoration === 'tree') paintTree(ctx, images, back);
      paintBlocks(ctx, face.blocks, back);
      if (face.decoration === 'heart') paintHeart(ctx, images);
      paintGutter(ctx, SHEET, back);
      break;
    case 'authored': {
      const dotted = face.paper === 'dotted';
      paintSheet(ctx, images, back, { grid: dotted });
      if (dotted) paintSparkles(ctx, images, back);
      const img = face.image === null ? null : authored(face.image.src);
      if (face.image !== null && img !== null) paintAuthored(ctx, images, img, face.image, back);
      paintGutter(ctx, SHEET, back);
      break;
    }
  }
  return canvas;
}

/** Draws `img` into a rectangle, mirrored horizontally when `flip`. */
function drawFlipped(ctx: CanvasRenderingContext2D, img: CanvasImageSource, x: number, y: number, w: number, h: number, flip: boolean) {
  if (!flip) {
    ctx.drawImage(img, x, y, w, h);
    return;
  }
  ctx.save();
  ctx.translate(x + w, y);
  ctx.scale(-1, 1);
  ctx.drawImage(img, 0, 0, w, h);
  ctx.restore();
}

/** The page sheet with its dot grid. Later drawing is clipped to the sheet's outline. */
function paintSheet(ctx: CanvasRenderingContext2D, images: Images, back: boolean, options: { grid: boolean }) {
  drawFlipped(ctx, images.pageSheet, 0, 0, SHEET.width, SHEET.height, back);
  ctx.globalCompositeOperation = 'source-atop';
  if (options.grid) {
    ctx.fillStyle = DOT_COLOR;
    const cols = DOT_COLUMNS;
    const rows = Math.floor(SHEET.height / DOT_SPACING);
    const x0 = (SHEET.width - (cols - 1) * DOT_SPACING) / 2;
    const y0 = (SHEET.height - (rows - 1) * DOT_SPACING) / 2;
    for (let r = 1; r < rows - 1; r++) {
      for (let c = 1; c < cols - 1; c++) {
        ctx.beginPath();
        ctx.arc(x0 + c * DOT_SPACING, y0 + r * DOT_SPACING, DOT_RADIUS, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

/** The shadow where the page curves into the spine: left edge on a front face, right on a back. */
function paintGutter(ctx: CanvasRenderingContext2D, area: { width: number; height: number; x?: number; y?: number }, back: boolean) {
  const x = area.x ?? 0;
  const y = area.y ?? 0;
  const w = area.width * SPINE_SHADOW.widthFraction;
  const spineX = back ? x + area.width : x;
  const g = ctx.createLinearGradient(spineX, 0, back ? spineX - w : spineX + w, 0);
  SPINE_SHADOW.colors.forEach((c, i) => g.addColorStop(SPINE_SHADOW.positions[i], c));
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = g;
  ctx.fillRect(back ? spineX - w : spineX, y, w, area.height);
  ctx.restore();
}

/** The box an authored image goes in, in sheet coordinates. Left-hand pages mirror it. */
export function authoredBox(area: PageImage['area'], back: boolean): Rect {
  if (area === 'sheet') return { x: 0, y: 0, width: SHEET.width, height: SHEET.height };
  const width = WRITING_AREA.w * SHEET.width;
  const x = WRITING_AREA.x * SHEET.width;
  return {
    x: back ? SHEET.width - x - width : x,
    y: WRITING_AREA.y * SHEET.height,
    width,
    height: WRITING_AREA.h * SHEET.height,
  };
}

/** Where an image of `size` lands in `box` with `fit`. */
export function fitRect(size: Size, box: Rect, fit: PageImage['fit']): Rect {
  if (fit === 'fill' || size.width <= 0 || size.height <= 0) return box;
  const sx = box.width / size.width;
  const sy = box.height / size.height;
  const k = fit === 'contain' ? Math.min(sx, sy) : Math.max(sx, sy);
  const width = size.width * k;
  const height = size.height * k;
  return { x: box.x + (box.width - width) / 2, y: box.y + (box.height - height) / 2, width, height };
}

/** An authored image over the base page, kept inside its box and the sheet's outline. */
function paintAuthored(ctx: CanvasRenderingContext2D, images: Images, img: HTMLImageElement, spec: PageImage, back: boolean) {
  const box = authoredBox(spec.area, back);
  const r = fitRect({ width: img.naturalWidth, height: img.naturalHeight }, box, spec.fit);
  ctx.save();
  ctx.beginPath();
  ctx.rect(box.x, box.y, box.width, box.height);
  ctx.clip();
  // Multiply would also paint where the sheet is transparent (its rounded corners), so the
  // sheet's outline is applied again afterwards. Normal is drawn on the sheet only.
  ctx.globalCompositeOperation = spec.blend === 'multiply' ? 'multiply' : 'source-atop';
  ctx.drawImage(img, r.x, r.y, r.width, r.height);
  ctx.restore();
  if (spec.blend === 'multiply') {
    ctx.save();
    ctx.globalCompositeOperation = 'destination-in';
    drawFlipped(ctx, images.pageSheet, 0, 0, SHEET.width, SHEET.height, back);
    ctx.restore();
  }
}

/** Writing margins. The spine side is wider so text clears the gutter. */
function margins(back: boolean) {
  const outer = SHEET.width * 0.09;
  const inner = SHEET.width * 0.13;
  return { left: back ? outer : inner, right: back ? inner : outer, top: SHEET.height * 0.12 };
}

function paintSparkles(ctx: CanvasRenderingContext2D, images: Images, back: boolean) {
  const w = SHEET.width * 0.065;
  const h = (w * images.sparkles.height) / images.sparkles.width;
  const x = back ? SHEET.width * 0.06 : SHEET.width * 0.085;
  ctx.drawImage(images.sparkles, x, SHEET.height * 0.032, w, h);
}

/** The tree and waves from journal.png, at the bottom of the outer edge as in the render. */
function paintTree(ctx: CanvasRenderingContext2D, images: Images, back: boolean) {
  // In journal.png the art is about 64% of the page width.
  const w = SHEET.width * 0.64;
  const h = (w * images.tree.height) / images.tree.width;
  const y = SHEET.height - h - SHEET.height * 0.012;
  drawFlipped(ctx, images.tree, back ? 0 : SHEET.width - w, y, w, h, !back);
}

function paintHeart(ctx: CanvasRenderingContext2D, images: Images) {
  const w = SHEET.width * 0.16;
  const h = (w * images.logoHeart.height) / images.logoHeart.width;
  ctx.save();
  ctx.globalAlpha = 0.85;
  ctx.drawImage(images.logoHeart, (SHEET.width - w) / 2, SHEET.height * 0.6, w, h);
  ctx.restore();
}

function paintTitlePage(ctx: CanvasRenderingContext2D, images: Images) {
  const cx = SHEET.width * 0.53;
  const sw = SHEET.width * 0.14;
  const sh = (sw * images.sparkles.height) / images.sparkles.width;
  ctx.drawImage(images.sparkles, cx - sw / 2, SHEET.height * 0.3, sw, sh);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = INK;
  ctx.font = `${SHEET.width * 0.16}px ${HAND_FONT}, cursive`;
  ctx.fillText('Mi journal', cx, SHEET.height * 0.5);
  ctx.fillStyle = INK_SOFT;
  ctx.font = `${SHEET.width * 0.036}px ${SANS_FONT}, sans-serif`;
  ctx.fillText('Un espacio donde puedes ser tú', cx, SHEET.height * 0.57);
  const ww = SHEET.width * 0.3;
  const wh = (ww * images.wordmark.height) / images.wordmark.width;
  ctx.save();
  ctx.globalAlpha = 0.55;
  ctx.drawImage(images.wordmark, cx - ww / 2, SHEET.height * 0.88, ww, wh);
  ctx.restore();
}

/** Text blocks, written line by line on the dot grid. */
function paintBlocks(ctx: CanvasRenderingContext2D, blocks: readonly Block[], back: boolean) {
  const m = margins(back);
  const width = SHEET.width - m.left - m.right;
  const line = DOT_SPACING * 2;
  const handSize = DOT_SPACING * 1.55;
  let y = m.top + line * 0.7;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  for (const block of blocks) {
    switch (block.type) {
      case 'date':
        ctx.fillStyle = INK_SOFT;
        ctx.font = `${DOT_SPACING * 0.78}px ${SANS_FONT}, sans-serif`;
        ctx.textAlign = 'right';
        ctx.fillText(block.text, m.left + width, y - line * 0.25);
        ctx.textAlign = 'left';
        y += line * 0.9;
        break;
      case 'title':
        ctx.fillStyle = INK;
        ctx.font = `${handSize * 1.45}px ${HAND_FONT}, cursive`;
        ctx.fillText(block.text, m.left, y);
        y += line * 1.25;
        break;
      case 'text':
        ctx.fillStyle = INK;
        ctx.font = `${handSize}px ${HAND_FONT}, cursive`;
        for (const l of wrap(ctx, block.text, width)) {
          ctx.fillText(l, m.left, y);
          y += line;
        }
        y += line * 0.4;
        break;
      case 'list':
        ctx.fillStyle = INK;
        ctx.font = `${handSize}px ${HAND_FONT}, cursive`;
        for (const item of block.items) {
          const lines = wrap(ctx, item, width - DOT_SPACING * 1.2);
          lines.forEach((l, i) => {
            if (i === 0) ctx.fillText('–', m.left, y);
            ctx.fillText(l, m.left + DOT_SPACING * 1.2, y);
            y += line;
          });
        }
        break;
      case 'quote':
        ctx.fillStyle = INK;
        ctx.font = `${handSize * 1.2}px ${HAND_FONT}, cursive`;
        ctx.textAlign = 'center';
        y = SHEET.height * 0.5;
        for (const l of wrap(ctx, block.text, width * 0.85)) {
          ctx.fillText(l, m.left + width / 2, y);
          y += line * 1.1;
        }
        ctx.textAlign = 'left';
        break;
    }
  }
}

function wrap(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const next = current === '' ? word : `${current} ${word}`;
    if (current !== '' && ctx.measureText(next).width > width) {
      lines.push(current);
      current = word;
    } else {
      current = next;
    }
  }
  if (current !== '') lines.push(current);
  return lines;
}

/**
 * The inside of a cover: the board with a tinted endpaper pasted over the sheet area. The front
 * endpaper is seen on the left (spine on the right), the back one on the right.
 */
function paintEndpaper(ctx: CanvasRenderingContext2D, images: Images, end: 'front' | 'back', back: boolean) {
  drawFlipped(ctx, images.coverBoard, 0, 0, COVER.width, COVER.height, back);
  // The endpaper covers the sheet area: from the spine, starting where the sheets start.
  const top = -COVER_TOP;
  const x = back ? COVER.width - SHEET.width : 0;
  const paper = document.createElement('canvas');
  paper.width = Math.round(SHEET.width);
  paper.height = Math.round(SHEET.height);
  const p = paper.getContext('2d');
  if (p === null) return;
  drawFlipped(p, images.pageSheet, 0, 0, paper.width, paper.height, back);
  p.globalCompositeOperation = 'source-atop';
  const tint = p.createLinearGradient(0, 0, paper.width, paper.height);
  tint.addColorStop(0, 'rgba(226, 205, 244, 0.55)');
  tint.addColorStop(1, 'rgba(250, 210, 222, 0.55)');
  p.fillStyle = tint;
  p.fillRect(0, 0, paper.width, paper.height);
  // A faint pattern of brand hearts.
  const hw = paper.width * 0.07;
  const hh = (hw * images.logoHeart.height) / images.logoHeart.width;
  p.globalAlpha = 0.09;
  for (let row = 0; row * hh * 2.2 < paper.height + hh; row++) {
    for (let col = 0; col * hw * 2.4 < paper.width + hw; col++) {
      const ox = col * hw * 2.4 + (row % 2) * hw * 1.2 + hw * 0.4;
      p.drawImage(images.logoHeart, ox, row * hh * 2.2 + hh * 0.5, hw, hh);
    }
  }
  p.globalAlpha = 1;
  const cx = paper.width / 2;
  if (end === 'front') {
    p.fillStyle = INK_SOFT;
    p.textAlign = 'center';
    p.font = `${paper.width * 0.04}px ${SANS_FONT}, sans-serif`;
    p.fillText('Este journal pertenece a', cx, paper.height * 0.42);
    p.strokeStyle = 'rgba(138, 120, 173, 0.55)';
    p.lineWidth = 2;
    p.setLineDash([2, 9]);
    p.lineCap = 'round';
    p.beginPath();
    p.moveTo(paper.width * 0.22, paper.height * 0.5);
    p.lineTo(paper.width * 0.78, paper.height * 0.5);
    p.stroke();
  } else {
    const lw = paper.width * 0.26;
    const lh = (lw * images.logoHeart.height) / images.logoHeart.width;
    p.drawImage(images.logoHeart, cx - lw / 2, paper.height * 0.33, lw, lh);
    const ww = paper.width * 0.42;
    const wh = (ww * images.wordmark.height) / images.wordmark.width;
    p.drawImage(images.wordmark, cx - ww / 2, paper.height * 0.33 + lh + paper.height * 0.05, ww, wh);
    p.fillStyle = INK_SOFT;
    p.textAlign = 'center';
    p.font = `${paper.width * 0.034}px ${SANS_FONT}, sans-serif`;
    p.fillText('Lo que escribes en papel también vive en tu app.', cx, paper.height * 0.33 + lh + wh + paper.height * 0.11);
  }
  paintGutter(p, { width: paper.width, height: paper.height }, back);
  ctx.drawImage(paper, x, top, SHEET.width, SHEET.height);
}
