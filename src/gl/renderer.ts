/**
 * Draws a frame of the book with WebGL: the shadow under the book, the ribbon, the spine, the
 * flat layers from `sceneLayers`, then the turning leaf through the fold shader.
 */
import { foldOf, type Vec } from '../fold/foldGeometry';
import {
  BOOK_SHADOW,
  COVER_SHADOW_ALPHA,
  CURL_SHADOW_ALPHA,
  CURL_SHADOW_WIDTH,
  DROP_SHADOW_ALPHA,
  DROP_SHADOW_SOFTNESS,
  FOLD_EPSILON,
  MAX_CURL_RADIUS_FRACTION,
  SHOW_THROUGH,
  UNDER_SHADOW_ALPHA,
  UNDER_SHADOW_WIDTH,
} from '../fold/constants';
import type { Rect, Size } from '../book/geometry';
import { hingeAngle, HINGE_PERSPECTIVE } from '../fold/hinge';
import { FOLD_FRAGMENT, FOLD_VERTEX, HINGE_FRAGMENT, HINGE_VERTEX, QUAD_FRAGMENT, QUAD_VERTEX, SHADOW_FRAGMENT } from './shaders';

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

type Program = { program: WebGLProgram; uniforms: Map<string, WebGLUniformLocation | null> };

/** Textures kept on the GPU. A spread with a turn needs at most 6 face textures plus images. */
const TEXTURE_CACHE_SIZE = 12;

export class GlRenderer {
  private readonly gl: WebGLRenderingContext;
  private readonly isGl2: boolean;
  private readonly quad: Program;
  private readonly shadow: Program;
  private readonly fold: Program;
  private readonly hinge: Program;
  private readonly buffer: WebGLBuffer;
  private readonly textures = new Map<string, WebGLTexture>();

  static create(canvas: HTMLCanvasElement): GlRenderer | null {
    const attributes: WebGLContextAttributes = { premultipliedAlpha: true, alpha: true, antialias: false };
    const gl2 = canvas.getContext('webgl2', attributes);
    const gl = gl2 ?? canvas.getContext('webgl', attributes);
    if (gl === null) return null;
    try {
      return new GlRenderer(gl, gl2 !== null);
    } catch (error) {
      console.error('[coralynk-journal] WebGL setup failed', error);
      return null;
    }
  }

  private constructor(gl: WebGLRenderingContext, isGl2: boolean) {
    this.gl = gl;
    this.isGl2 = isGl2;
    this.quad = link(gl, QUAD_VERTEX, QUAD_FRAGMENT);
    this.shadow = link(gl, QUAD_VERTEX, SHADOW_FRAGMENT);
    this.fold = link(gl, FOLD_VERTEX, FOLD_FRAGMENT);
    this.hinge = link(gl, HINGE_VERTEX, HINGE_FRAGMENT);
    const buffer = gl.createBuffer();
    if (buffer === null) throw new Error('no buffer');
    this.buffer = buffer;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  }

  /** Drops one face's texture, so it is repainted the next time it is drawn. */
  invalidate(id: string): void {
    const t = this.textures.get(id);
    if (t === undefined) return;
    this.gl.deleteTexture(t);
    this.textures.delete(id);
  }

  /** Drops every texture, e.g. when faces are repainted at another resolution. */
  clearTextures(): void {
    for (const t of this.textures.values()) this.gl.deleteTexture(t);
    this.textures.clear();
  }

  dispose(): void {
    this.clearTextures();
    const gl = this.gl;
    gl.deleteBuffer(this.buffer);
    for (const p of [this.quad, this.shadow, this.fold, this.hinge]) gl.deleteProgram(p.program);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  }

  render(frame: FrameDraw, source: TextureSource, pixelWidth: number, pixelHeight: number): void {
    const gl = this.gl;
    gl.viewport(0, 0, pixelWidth, pixelHeight);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const v = frame.view;
    const view = [v.x + v.width / 2, v.y + v.height / 2, 2 / v.width, 2 / v.height];

    this.use(this.shadow, view);
    for (const r of frame.shadows) {
      const blur = BOOK_SHADOW.blur;
      const box = { x: r.x, y: r.y + BOOK_SHADOW.offsetY, width: r.width, height: r.height };
      this.setRect(this.shadow, { x: box.x - 2 * blur, y: box.y - 2 * blur, width: box.width + 4 * blur, height: box.height + 4 * blur });
      gl.uniform4f(this.shadow.uniforms.get('u_box')!, box.x, box.y, box.width, box.height);
      gl.uniform1f(this.shadow.uniforms.get('u_blur')!, blur);
      gl.uniform1f(this.shadow.uniforms.get('u_alpha')!, BOOK_SHADOW.alpha);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    this.use(this.quad, view);
    for (const layer of frame.flat) {
      this.bindTexture(0, layer.texture, source);
      gl.uniform1i(this.quad.uniforms.get('u_texture')!, 0);
      gl.uniform1f(this.quad.uniforms.get('u_flip')!, layer.flip ? 1 : 0);
      gl.uniform2f(this.quad.uniforms.get('u_uvY')!, layer.uvTop ?? 0, 1);
      this.setRect(this.quad, layer.rect);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    const f = frame.fold;
    if (f === null) return;
    if (f.isCover) {
      this.drawHinge(f, source, view, v);
      return;
    }
    const fold = foldOf(f.grab, f.drive, f.size, MAX_CURL_RADIUS_FRACTION * f.size.width, FOLD_EPSILON);
    if (fold === null) {
      // At rest: the leaf lies flat on the right.
      this.use(this.quad, view);
      this.bindTexture(0, f.front, source);
      gl.uniform1i(this.quad.uniforms.get('u_texture')!, 0);
      gl.uniform1f(this.quad.uniforms.get('u_flip')!, 0);
      gl.uniform2f(this.quad.uniforms.get('u_uvY')!, 0, 1);
      this.setRect(this.quad, { x: f.origin.x, y: f.origin.y, ...f.size });
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      return;
    }
    const p = this.fold;
    this.use(p, view);
    this.setRect(p, v);
    this.bindTexture(0, f.front, source);
    this.bindTexture(1, f.back, source);
    const u = (name: string) => p.uniforms.get(name)!;
    const w = f.size.width;
    gl.uniform1i(u('u_front'), 0);
    gl.uniform1i(u('u_back'), 1);
    gl.uniform2f(u('u_origin'), f.origin.x, f.origin.y);
    gl.uniform2f(u('u_size'), f.size.width, f.size.height);
    gl.uniform2f(u('u_axis'), fold.axis.x, fold.axis.y);
    gl.uniform2f(u('u_normal'), fold.line.normal.x, fold.line.normal.y);
    gl.uniform1f(u('u_radius'), fold.radius);
    gl.uniform1f(u('u_showThrough'), f.isCover ? 0 : SHOW_THROUGH);
    gl.uniform1f(u('u_underShadowAlpha'), UNDER_SHADOW_ALPHA);
    gl.uniform1f(u('u_underShadowWidth'), UNDER_SHADOW_WIDTH * w);
    gl.uniform1f(u('u_curlShadowAlpha'), CURL_SHADOW_ALPHA);
    gl.uniform1f(u('u_curlShadowWidth'), CURL_SHADOW_WIDTH * w);
    gl.uniform1f(u('u_dropShadowAlpha'), DROP_SHADOW_ALPHA);
    gl.uniform1f(u('u_dropShadowSoftness'), DROP_SHADOW_SOFTNESS * w);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  /** A cover turning as a rigid board. */
  private drawHinge(f: FoldDraw, source: TextureSource, view: number[], v: Rect): void {
    const gl = this.gl;
    const p = this.hinge;
    const { cos, sin } = hingeAngle(f.drive, f.size);
    this.use(p, view);
    this.setRect(p, v);
    this.bindTexture(0, f.front, source);
    this.bindTexture(1, f.back, source);
    const u = (name: string) => p.uniforms.get(name)!;
    gl.uniform1i(u('u_front'), 0);
    gl.uniform1i(u('u_back'), 1);
    gl.uniform2f(u('u_origin'), f.origin.x, f.origin.y);
    gl.uniform2f(u('u_size'), f.size.width, f.size.height);
    gl.uniform1f(u('u_cos'), cos);
    gl.uniform1f(u('u_sin'), sin);
    gl.uniform1f(u('u_persp'), HINGE_PERSPECTIVE / f.size.width);
    gl.uniform1f(u('u_shadowAlpha'), COVER_SHADOW_ALPHA);
    gl.uniform1f(u('u_shadowSoftness'), DROP_SHADOW_SOFTNESS * f.size.width);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  private use(p: Program, view: number[]): void {
    const gl = this.gl;
    gl.useProgram(p.program);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    const loc = gl.getAttribLocation(p.program, 'a_unit');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.uniform4f(p.uniforms.get('u_view')!, view[0], view[1], view[2], view[3]);
  }

  private setRect(p: Program, r: Rect): void {
    this.gl.uniform4f(p.uniforms.get('u_rect')!, r.x, r.y, r.width, r.height);
  }

  private bindTexture(unit: number, id: string, source: TextureSource): void {
    const gl = this.gl;
    // Upload on the target unit, so a new texture never replaces another unit's binding.
    gl.activeTexture(gl.TEXTURE0 + unit);
    let texture = this.textures.get(id);
    if (texture === undefined) {
      texture = this.upload(source.get(id));
      if (this.textures.size >= TEXTURE_CACHE_SIZE) {
        const oldest = this.textures.keys().next().value as string;
        gl.deleteTexture(this.textures.get(oldest)!);
        this.textures.delete(oldest);
      }
    } else {
      // Most recently used last.
      this.textures.delete(id);
    }
    this.textures.set(id, texture);
    gl.bindTexture(gl.TEXTURE_2D, texture);
  }

  private upload(image: TexImageSource): WebGLTexture {
    const gl = this.gl;
    const texture = gl.createTexture();
    if (texture === null) throw new Error('no texture');
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    if (this.isGl2) {
      // WebGL 2 allows mipmaps on any size, which keeps small books from shimmering.
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    } else {
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    }
    return texture;
  }
}

function link(gl: WebGLRenderingContext, vertex: string, fragment: string): Program {
  const program = gl.createProgram();
  if (program === null) throw new Error('no program');
  for (const [type, src] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type);
    if (shader === null) throw new Error('no shader');
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      throw new Error(`shader compile failed: ${gl.getShaderInfoLog(shader)}`);
    }
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(`shader link failed: ${gl.getProgramInfoLog(program)}`);
  }
  const uniforms = new Map<string, WebGLUniformLocation | null>();
  const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number;
  for (let i = 0; i < count; i++) {
    const info = gl.getActiveUniform(program, i);
    if (info) uniforms.set(info.name, gl.getUniformLocation(program, info.name));
  }
  return { program, uniforms };
}
