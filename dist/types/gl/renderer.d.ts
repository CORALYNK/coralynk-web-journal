/**
 * Draws a frame of the book with WebGL: the shadow under the book, the ribbon, the spine, the
 * flat layers from `sceneLayers`, then the turning leaf through the fold shader.
 */
import { type Vec } from '../fold/foldGeometry';
import type { Rect, Size } from '../book/geometry';
export interface TextureSource {
    /** The texture for a face id or image name, created on first use. */
    get(id: string): TexImageSource;
}
export interface FlatDraw {
    readonly texture: string;
    readonly rect: Rect;
    readonly flip: boolean;
    /** Draw only the texture rows from this fraction down (default 0). */
    readonly uvTop?: number;
}
export interface FoldDraw {
    readonly front: string;
    readonly back: string;
    /** The leaf's top-left corner in the book frame and its size. */
    readonly origin: Vec;
    readonly size: Size;
    readonly grab: Vec;
    readonly drive: Vec;
    readonly isCover: boolean;
}
export interface FrameDraw {
    /** Book-frame rectangle shown by the canvas. */
    readonly view: Rect;
    readonly shadows: readonly Rect[];
    readonly flat: readonly FlatDraw[];
    readonly fold: FoldDraw | null;
}
export declare class GlRenderer {
    private readonly gl;
    private readonly isGl2;
    private readonly quad;
    private readonly shadow;
    private readonly fold;
    private readonly hinge;
    private readonly buffer;
    private readonly textures;
    static create(canvas: HTMLCanvasElement): GlRenderer | null;
    private constructor();
    /** Drops one face's texture, so it is repainted the next time it is drawn. */
    invalidate(id: string): void;
    /** Drops every texture, e.g. when faces are repainted at another resolution. */
    clearTextures(): void;
    dispose(): void;
    render(frame: FrameDraw, source: TextureSource, pixelWidth: number, pixelHeight: number): void;
    /** A cover turning as a rigid board. */
    private drawHinge;
    private use;
    private setRect;
    private bindTexture;
    private upload;
}
