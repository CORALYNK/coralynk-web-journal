/**
 * Geometry of the two-sided book, in "book units": pixels of the generated assets, which are
 * all scaled to a book-body height of 1500 (see scripts/build-assets.sh).
 *
 * The book frame has its origin where the spine meets the top edge of the page sheets, `x` to
 * the right and `y` down. Right-hand pages span `x` in `[0, W]`, left-hand pages `[-W, 0]`.
 * This is the app's sheet coordinate system (spine on the left edge, `foldGeometry.ts`)
 * extended to the left, where a fully turned sheet lands at `x = -W`.
 *
 * Every leaf (cover or page) is hinged at the spine, so a leaf's local coordinates are the
 * book frame shifted down or up by the leaf's top edge: local `x` is the distance from the
 * spine on both sides.
 */
import layoutSpec from '../../assets/source/layout.json';

export interface Size {
  readonly width: number;
  readonly height: number;
}

export interface Rect extends Size {
  readonly x: number;
  readonly y: number;
}

/** Height every generated book image is scaled to. Must match BODY_H in build-assets.sh. */
export const BODY_HEIGHT = 1500;

const spec = layoutSpec;

/** `book-body.webp`: board and page-stack edges, spine on the left. */
export const BODY: Size = {
  width: (BODY_HEIGHT * spec.bookBody.width) / spec.bookBody.height,
  height: BODY_HEIGHT,
};

/** Where the sheet's top-left corner sits inside the body, from layout.json. */
const SHEET_OFFSET = { x: spec.sheet.x * BODY.width, y: spec.sheet.y * BODY.height };

/**
 * Where content goes on a right-hand page, as fractions of the sheet, from layout.json: clear
 * of the rounded corners and a little wider from the spine. Left-hand pages mirror it.
 */
export const WRITING_AREA = spec.writingArea;

/** A page sheet (`page-sheet.webp`). */
export const SHEET: Size = { width: spec.sheet.w * BODY.width, height: spec.sheet.h * BODY.height };

/**
 * A cover board: the body silhouette from the spine to the outer edge (the generated cover
 * images are cropped the same way).
 */
export const COVER: Size = { width: BODY.width - SHEET_OFFSET.x, height: BODY.height };

/** The body image placed on the right of the spine, so its sheet area starts at the spine. */
export const BODY_RIGHT: Rect = { x: -SHEET_OFFSET.x, y: -SHEET_OFFSET.y, ...BODY };
/** The same image mirrored onto the left. Drawn flipped. */
export const BODY_LEFT: Rect = { x: SHEET_OFFSET.x - BODY.width, y: -SHEET_OFFSET.y, ...BODY };

/** Top edge of a cover leaf in the book frame. Page leaves start at 0. */
export const COVER_TOP = -SHEET_OFFSET.y;

/** How far the ribbon hangs below the book, as a fraction of the body height. */
const RIBBON_TAIL = 0.07;

/** The ribbon's tail: the part of `ribbon.webp` that hangs out below the book. */
export const RIBBON_TAIL_RECT: Rect & { readonly uvTop: number } = (() => {
  const width = spec.ribbon.w * BODY.width;
  const height = spec.ribbon.h * BODY.height;
  const bookBottom = BODY_RIGHT.y + BODY.height;
  // Starts a little under the book so the seam never shows.
  const tail = (RIBBON_TAIL + 0.01) * BODY.height;
  return {
    x: BODY_RIGHT.x + spec.ribbon.x * BODY.width,
    y: bookBottom - 0.01 * BODY.height,
    width,
    height: tail,
    uvTop: 1 - tail / height,
  };
})();

/**
 * The element's layout box: the open book and the ribbon's tail. Closed, the book is centred
 * in it.
 */
export const SCENE: Rect = (() => {
  const bottom = RIBBON_TAIL_RECT.y + RIBBON_TAIL_RECT.height;
  return { x: -COVER.width, y: COVER_TOP, width: 2 * COVER.width, height: bottom - COVER_TOP };
})();

/**
 * Room the canvas takes beyond the layout box, in book units, so curls rising past the top
 * and bottom edges and the shadows are not clipped. It overflows the element.
 */
export const BLEED = { x: 0.06 * COVER.width, top: 0.14 * BODY.height, bottom: 0.08 * BODY.height } as const;

/** The area the canvas draws: the scene plus the bleed. */
export const CANVAS_VIEW: Rect = {
  x: SCENE.x - BLEED.x,
  y: SCENE.y - BLEED.top,
  width: SCENE.width + 2 * BLEED.x,
  height: SCENE.height + BLEED.top + BLEED.bottom,
};
