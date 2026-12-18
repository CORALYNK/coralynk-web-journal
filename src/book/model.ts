/**
 * Which leaves and faces are on screen for a given book state. Pure, so it can be tested
 * without a canvas.
 *
 * The book is a list of leaves hinged at the spine: the front cover, the page leaves and the
 * back cover. `turned` counts the leaves lying on the left. `0` is the book closed on its front
 * cover, `leafCount` closed on its back cover, anything between is open at a spread.
 *
 * Each leaf has a front face, seen on the right before it is turned, and a back face, seen on
 * the left after. Back faces are painted the way they look on the left (spine on their right
 * edge), which is also what the fold shader expects.
 */
import { BODY_LEFT, BODY_RIGHT, COVER, COVER_TOP, SHEET, type Rect, type Size } from './geometry';

export type LeafKind = 'cover' | 'page';

export interface Leaf {
  readonly kind: LeafKind;
  /** Ids of the faces, resolved to textures by the page painter. */
  readonly front: string;
  readonly back: string;
}

/** A leaf's size and where its local origin (top-left, at the spine) is in the book frame. */
export interface LeafFrame {
  readonly size: Size;
  readonly top: number;
}

export function leafFrame(leaf: Leaf): LeafFrame {
  return leaf.kind === 'cover' ? { size: COVER, top: COVER_TOP } : { size: SHEET, top: 0 };
}

/**
 * Faces lying flat reach this far past the spine (book units), under the other side, so no
 * hairline of the body shows between the two pages after rounding.
 */
export const SPINE_OVERLAP = 1;

/** The rectangle a leaf covers when it lies flat on the right (`side = 1`) or left (`-1`). */
export function leafRect(leaf: Leaf, side: 1 | -1): Rect {
  const { size, top } = leafFrame(leaf);
  const width = size.width + SPINE_OVERLAP;
  return { x: side === 1 ? -SPINE_OVERLAP : -size.width, y: top, width, height: size.height };
}

export type BookState = 'closed-front' | 'open' | 'closed-back';

export function bookState(turned: number, leafCount: number): BookState {
  if (turned <= 0) return 'closed-front';
  if (turned >= leafCount) return 'closed-back';
  return 'open';
}

/** One flat image of the scene. `flip` mirrors the texture horizontally. */
export interface FlatLayer {
  readonly texture: string;
  readonly rect: Rect;
  readonly flip: boolean;
}

export interface SceneLayers {
  /** Sides of the book that rest on the table, for the shadow under the book. */
  readonly restingRects: Rect[];
  /** Body images and the top face of each side, bottom first. */
  readonly flat: FlatLayer[];
}

/**
 * The flat layers when `turning` (if any) is lifted off the book: everything except the
 * turning leaf, which the fold shader draws on top.
 *
 * - `turned` leaves lie on the left. A turning leaf is `turned` (a forward turn) or
 *   `turned - 1` (a backward turn); it is excluded from both sides.
 * - The body image (board and page-stack edges) sits under a side while that side holds a page
 *   leaf, counting the turning one, so the stack edges stay until the turn settles.
 * - Each side shows the face of its topmost leaf.
 * - Both bodies are drawn before both faces, because each body reaches a little past the spine.
 * - The shadow under each side covers what is drawn there.
 */
export function sceneLayers(leaves: readonly Leaf[], turned: number, turning: number | null): SceneLayers {
  const n = leaves.length;
  const lastLeft = (turning ?? turned) - 1;
  const firstRight = turning === null ? turned : turning + 1;
  const pageIn = (from: number, to: number) => {
    for (let i = Math.max(from, 0); i <= Math.min(to, n - 1); i++) if (leaves[i].kind === 'page') return true;
    return false;
  };

  const left: FlatLayer[] = [];
  const right: FlatLayer[] = [];
  if (pageIn(0, turning ?? lastLeft)) left.push({ texture: 'book-body', rect: BODY_LEFT, flip: true });
  if (pageIn(turning ?? firstRight, n - 1)) right.push({ texture: 'book-body', rect: BODY_RIGHT, flip: false });
  if (lastLeft >= 0) {
    const leaf = leaves[lastLeft];
    left.push({ texture: leaf.back, rect: leafRect(leaf, -1), flip: false });
  }
  if (firstRight <= n - 1) {
    const leaf = leaves[firstRight];
    right.push({ texture: leaf.front, rect: leafRect(leaf, 1), flip: false });
  }

  const restingRects: Rect[] = [];
  for (const side of [left, right]) if (side.length > 0) restingRects.push(bounds(side.map((l) => l.rect)));
  // Bodies first: each body reaches a little past the spine, under the other side's page.
  const isBody = (l: FlatLayer) => l.texture === 'book-body';
  const flat = [...left.filter(isBody), ...right.filter(isBody), ...left.filter((l) => !isBody(l)), ...right.filter((l) => !isBody(l))];
  return { flat, restingRects };
}

function bounds(rects: readonly Rect[]): Rect {
  const x = Math.min(...rects.map((r) => r.x));
  const y = Math.min(...rects.map((r) => r.y));
  const right = Math.max(...rects.map((r) => r.x + r.width));
  const bottom = Math.max(...rects.map((r) => r.y + r.height));
  return { x, y, width: right - x, height: bottom - y };
}

/**
 * Horizontal shift that centres the book when it is closed, from the turn position (`turned`
 * plus the progress of a turning leaf). Open it is 0; closed on the front cover, the book sits
 * right of the spine and shifts left by half a cover, and the other way at the back.
 */
export function centringShift(position: number, leafCount: number): number {
  const half = COVER.width / 2;
  if (position < 1) return -half * (1 - smooth(Math.max(position, 0)));
  if (position > leafCount - 1) return half * smooth(Math.min(position - (leafCount - 1), 1));
  return 0;
}

function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}
