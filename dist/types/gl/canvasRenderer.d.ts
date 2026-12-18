/**
 * Fallback for browsers without WebGL: the same frame drawn with the 2D canvas, without the
 * fold. The controller runs turns instantly in this mode, so a turning leaf is only drawn at
 * rest.
 */
import type { FrameDraw, TextureSource } from './renderer';
export declare class CanvasRenderer {
    private readonly ctx;
    static create(canvas: HTMLCanvasElement): CanvasRenderer | null;
    private constructor();
    clearTextures(): void;
    invalidate(_id: string): void;
    dispose(): void;
    render(frame: FrameDraw, source: TextureSource, pixelWidth: number, pixelHeight: number): void;
}
