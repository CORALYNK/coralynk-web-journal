export interface Size {
    readonly width: number;
    readonly height: number;
}
export interface Rect extends Size {
    readonly x: number;
    readonly y: number;
}
/** Height every generated book image is scaled to. Must match BODY_H in build-assets.sh. */
export declare const BODY_HEIGHT = 1500;
/** `book-body.webp`: board and page-stack edges, spine on the left. */
export declare const BODY: Size;
/**
 * Where content goes on a right-hand page, as fractions of the sheet, from layout.json: clear
 * of the rounded corners and a little wider from the spine. Left-hand pages mirror it.
 */
export declare const WRITING_AREA: {
    x: number;
    y: number;
    w: number;
    h: number;
};
/** A page sheet (`page-sheet.webp`). */
export declare const SHEET: Size;
/**
 * A cover board: the body silhouette from the spine to the outer edge (the generated cover
 * images are cropped the same way).
 */
export declare const COVER: Size;
/** The body image placed on the right of the spine, so its sheet area starts at the spine. */
export declare const BODY_RIGHT: Rect;
/** The same image mirrored onto the left. Drawn flipped. */
export declare const BODY_LEFT: Rect;
/** Top edge of a cover leaf in the book frame. Page leaves start at 0. */
export declare const COVER_TOP: number;
/** The ribbon's tail: the part of `ribbon.webp` that hangs out below the book. */
export declare const RIBBON_TAIL_RECT: Rect & {
    readonly uvTop: number;
};
/**
 * The element's layout box: the open book and the ribbon's tail. Closed, the book is centred
 * in it.
 */
export declare const SCENE: Rect;
/**
 * Room the canvas takes beyond the layout box, in book units, so curls rising past the top
 * and bottom edges and the shadows are not clipped. It overflows the element.
 */
export declare const BLEED: {
    readonly x: number;
    readonly top: number;
    readonly bottom: number;
};
/** The area the canvas draws: the scene plus the bleed. */
export declare const CANVAS_VIEW: Rect;
