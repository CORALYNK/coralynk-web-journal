/**
 * What is in the book: its leaves and the face drawn on each side of them.
 *
 * A book always has the two covers and their endpapers. Its pages come from one of two places:
 *
 * - Authored pages (`bookFromPages`): one image per page, drawn over the base blank page. This
 *   is what a landing page provides with `<journal-page>` children or the `pages` property.
 * - The built-in sample (`SAMPLE_BOOK`): placeholder entries in Spanish, shown when no pages
 *   are given.
 *
 * Pages are numbered from 1 in reading order. Odd pages are right-hand pages (a leaf's front),
 * even pages left-hand pages (a leaf's back). An odd page count leaves the last left-hand page
 * blank.
 */
import type { Leaf } from './model';
export type Block = {
    readonly type: 'date';
    readonly text: string;
} | {
    readonly type: 'title';
    readonly text: string;
} | {
    readonly type: 'text';
    readonly text: string;
} | {
    readonly type: 'list';
    readonly items: readonly string[];
} | {
    readonly type: 'quote';
    readonly text: string;
};
/** The base page an authored image is drawn on. */
export type Paper = 
/** The printed Coralynk page: dot grid and the sparkles in the top corner. */
'dotted'
/** The bare sheet. */
 | 'plain';
/** How an authored image is placed on its page. */
export interface PageImage {
    readonly src: string;
    /**
     * The box the image goes in: the writing area (`layout.json`, clear of the rounded corners)
     * or the whole sheet. Default `writing`.
     */
    readonly area: 'writing' | 'sheet';
    /** `contain` keeps the whole image, `cover` fills the box and crops, `fill` stretches. */
    readonly fit: 'contain' | 'cover' | 'fill';
    /**
     * `multiply` makes white transparent, so ink on a white background looks printed on the
     * page (the app draws scans the same way). `normal` draws the image as it is.
     */
    readonly blend: 'multiply' | 'normal';
}
/** One authored page, as given by a `<journal-page>` element or the `pages` property. */
export interface PageSpec {
    /** Image drawn over the page. Omit for a blank page. */
    readonly src?: string;
    readonly paper?: Paper;
    readonly area?: PageImage['area'];
    readonly fit?: PageImage['fit'];
    readonly blend?: PageImage['blend'];
    /** What the page shows, for screen readers. */
    readonly alt?: string;
}
export type Face = {
    readonly kind: 'image';
    readonly image: 'coverFront' | 'coverBack' | 'bookBody';
} | {
    readonly kind: 'endpaper';
    readonly end: 'front' | 'back';
} | {
    readonly kind: 'title-page';
} | {
    readonly kind: 'page';
    readonly blocks: readonly Block[];
    readonly decoration?: 'tree' | 'heart';
} | {
    readonly kind: 'authored';
    readonly paper: Paper;
    readonly image: PageImage | null;
    readonly alt?: string;
};
export interface Book {
    readonly leaves: readonly Leaf[];
    readonly faces: ReadonlyMap<string, Face>;
    /** Number of pages between the endpapers. */
    readonly pageCount: number;
}
/** A book of authored pages. With no pages it is just the covers and endpapers. */
export declare function bookFromPages(pages: readonly PageSpec[]): Book;
/** The built-in sample: a title page and seven placeholder pages. */
export declare const SAMPLE_BOOK: Book;
/** Whether a face is seen on the left (a leaf's back), so its spine is on its right edge. */
export declare function isBackFace(book: Book, id: string): boolean;
/** The page number of a face, or `null` for covers and endpapers. */
export declare function pageNumber(id: string): number | null;
/** Every image source the book's pages use. */
export declare function imageSources(book: Book): string[];
/** Ids of the faces that draw `src`. */
export declare function facesUsing(book: Book, src: string): string[];
