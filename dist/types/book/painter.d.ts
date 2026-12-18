/**
 * Paints each face of the book onto a 2D canvas, which the renderer uploads as a texture.
 *
 * Faces are painted in book units scaled by `scale`. Back faces are painted as seen on the
 * left: the sheet image is mirrored so its square spine edge is on the right, and the margins
 * and gutter shadow follow; text and artwork are never mirrored.
 */
import { type Images } from '../assets';
import { type Book, type PageImage } from './content';
import { type Rect, type Size } from './geometry';
/** Loaded authored images by source, or `null` while one is loading or failed. */
export type AuthoredImages = (src: string) => HTMLImageElement | null;
export declare function faceSize(book: Book, id: string): Size;
export declare function paintFace(book: Book, id: string, images: Images, authored: AuthoredImages, scale: number): HTMLCanvasElement;
/** The box an authored image goes in, in sheet coordinates. Left-hand pages mirror it. */
export declare function authoredBox(area: PageImage['area'], back: boolean): Rect;
/** Where an image of `size` lands in `box` with `fit`. */
export declare function fitRect(size: Size, box: Rect, fit: PageImage['fit']): Rect;
