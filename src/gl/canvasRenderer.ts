/**
 * Fallback for browsers without WebGL: the same frame drawn with the 2D canvas, without the
 * fold. The controller runs turns instantly in this mode, so a turning leaf is only drawn at
 * rest.
 */
import type { FrameDraw, TextureSource } from './renderer';

export class CanvasRenderer {
  private readonly ctx: CanvasRenderingContext2D;

  static create(canvas: HTMLCanvasElement): CanvasRenderer | null {
    const ctx = canvas.getContext('2d');
    return ctx === null ? null : new CanvasRenderer(ctx);
  }

  private constructor(ctx: CanvasRenderingContext2D) {
    this.ctx = ctx;
  }

  clearTextures(): void {}

  invalidate(_id: string): void {}

  dispose(): void {}

  render(frame: FrameDraw, source: TextureSource, pixelWidth: number, pixelHeight: number): void {
    const ctx = this.ctx;
    const v = frame.view;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, pixelWidth, pixelHeight);
    ctx.setTransform(pixelWidth / v.width, 0, 0, pixelHeight / v.height, (-v.x * pixelWidth) / v.width, (-v.y * pixelHeight) / v.height);
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.2)';
    ctx.shadowBlur = 40;
    ctx.shadowOffsetY = 20;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.01)';
    for (const r of frame.shadows) ctx.fillRect(r.x, r.y, r.width, r.height);
    ctx.restore();
    for (const layer of frame.flat) {
      const r = layer.rect;
      const img = source.get(layer.texture) as HTMLCanvasElement | HTMLImageElement;
      const sy = (layer.uvTop ?? 0) * img.height;
      const sh = img.height - sy;
      ctx.save();
      ctx.translate(layer.flip ? r.x + r.width : r.x, r.y);
      if (layer.flip) ctx.scale(-1, 1);
      ctx.drawImage(img, 0, sy, img.width, sh, 0, 0, r.width, r.height);
      ctx.restore();
    }
  }
}
