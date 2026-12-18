/**
 * `<coralynk-journal>`: the Coralynk journal as a web component.
 *
 * Drag a page (or a cover) to fold it over the spine, or click a side to turn it. Arrow keys,
 * Page Up / Page Down, Home and End work when the element has focus. The book can be closed on
 * its front or its back cover.
 *
 * Attributes:
 * - `start`: `closed-front` (default), `open` or `closed-back`.
 * - `label`: accessible name (default "Journal de Coralynk").
 * - `variant`: the journal model, `default` (pink) or `gray` (grey linen). Can be changed at any
 *   time, also through the `variant` property. Unknown values fall back to `default`.
 *
 * Content: one `<journal-page>` child per page, in reading order, each with an image drawn
 * over the base blank page (see `JournalPageElement`), or the `pages` property. Without
 * either, the built-in sample entries are shown.
 *
 * Events: `journal-turn` (bubbles, composed) with `detail: { turned, state }` after every
 * turn settles.
 */
import { DEFAULT_VARIANT, loadFonts, loadImages, parseVariant, type Images, type JournalVariant } from './assets';
import { bookFromPages, facesUsing, imageSources, pageNumber, SAMPLE_BOOK, type Book, type PageSpec } from './book/content';
import { readPageElement } from './JournalPageElement';
import { BLEED, CANVAS_VIEW, RIBBON_TAIL_RECT, SCENE, type Rect } from './book/geometry';
import { bookState, centringShift, leafFrame, sceneLayers, type BookState } from './book/model';
import { paintFace } from './book/painter';
import { TAP_MS, TAP_SLOP } from './fold/constants';
import type { Vec } from './fold/foldGeometry';
import { TurnController } from './fold/turnController';
import type { Direction } from './fold/turnRelease';
import { CanvasRenderer } from './gl/canvasRenderer';
import { GlRenderer, type FrameDraw, type TextureSource } from './gl/renderer';

export interface JournalTurnDetail {
  /** Leaves lying on the left: 0 closed on the front cover, `leafCount` closed on the back. */
  readonly turned: number;
  readonly state: BookState;
}

type Renderer = GlRenderer | CanvasRenderer;

const STYLE = `
:host {
  display: block;
  position: relative;
  aspect-ratio: ${SCENE.width} / ${SCENE.height};
  width: 100%;
  max-width: 100%;
  -webkit-tap-highlight-color: transparent;
  user-select: none;
  -webkit-user-select: none;
  outline: none;
}
:host([hidden]) { display: none; }
:host(:focus-visible) { outline: 2px solid #9A66EA; outline-offset: 6px; border-radius: 16px; }
/* The canvas overflows the element so curls and shadows past its edges are not clipped. */
canvas {
  position: absolute;
  left: ${(-100 * BLEED.x) / SCENE.width}%;
  top: ${(-100 * BLEED.top) / SCENE.height}%;
  width: ${(100 * CANVAS_VIEW.width) / SCENE.width}%;
  height: ${(100 * CANVAS_VIEW.height) / SCENE.height}%;
  display: block;
  pointer-events: none;
  opacity: 0;
  transition: opacity 400ms ease;
}
canvas.ready { opacity: 1; }
/* Input stays inside the element's own box, so the overflow never covers the page around it. */
.input { position: absolute; inset: 0; touch-action: pan-y; }
.input.can-turn { cursor: pointer; }
.input.dragging { cursor: grabbing; }
.status {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
`;

/** Faces repainted when the needed resolution changes by more than this factor. */
const RESCALE_FACTOR = 1.25;
/** Highest resolution of painted faces, as a fraction of the asset resolution. */
const MAX_TEXTURE_SCALE = 1;
const MIN_TEXTURE_SCALE = 0.3;
/** Painted faces kept by the 2D fallback: a spread, its neighbours and the covers. */
const FACE_CANVAS_CACHE = 8;
/** Horizontal travel, in CSS pixels, that turns a page when there is no fold. */
const SWIPE_DISTANCE = 40;

export class CoralynkJournalElement extends HTMLElement {
  static readonly tagName = 'coralynk-journal';
  static get observedAttributes(): string[] {
    return ['label', 'variant'];
  }

  private canvas: HTMLCanvasElement;
  /** Receives pointer input; covers the element's box. */
  private readonly input: HTMLElement;
  private readonly status: HTMLElement;
  private renderer: Renderer | null = null;
  private images: Images | null = null;
  private controller: TurnController;
  private resizeObserver: ResizeObserver | null = null;
  private motionQuery: MediaQueryList | null = null;
  private frameRequest = 0;
  private lastTime = 0;
  private pixelSize = { width: 0, height: 0 };
  private textureScale = 0;
  private readonly faceCanvases = new Map<string, HTMLCanvasElement>();
  private press: {
    id: number;
    x: number;
    y: number;
    time: number;
    direction: Direction;
    samples: { x: number; t: number }[];
  } | null = null;
  private started = false;
  private connectedOnce = false;
  private book: Book = SAMPLE_BOOK;
  /** Pages set with the `pages` property; they take precedence over `<journal-page>` children. */
  private assignedPages: readonly PageSpec[] | null = null;
  private childObserver: MutationObserver | null = null;
  private rebuildQueued = false;
  private readonly authoredImages = new Map<string, { img: HTMLImageElement; ready: boolean }>();

  constructor() {
    super();
    const root = this.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = STYLE;
    this.canvas = document.createElement('canvas');
    this.canvas.setAttribute('aria-hidden', 'true');
    this.input = document.createElement('div');
    this.input.className = 'input';
    this.status = document.createElement('div');
    this.status.className = 'status';
    this.status.setAttribute('aria-live', 'polite');
    root.append(style, this.canvas, this.input, this.status);
    this.controller = this.makeController(0);
  }

  // --- Public API -------------------------------------------------------------------------

  /** Number of leaves, covers included. `turned` goes from 0 to this. */
  get leafCount(): number {
    return this.book.leaves.length;
  }

  /**
   * The authored pages, in reading order. Setting it replaces the `<journal-page>` children as
   * the source of pages; set `null` to go back to them.
   */
  get pages(): readonly PageSpec[] | null {
    return this.assignedPages ?? this.childPages();
  }

  set pages(value: readonly PageSpec[] | null) {
    this.assignedPages = value === null ? null : [...value];
    this.rebuild();
  }

  /** Leaves lying on the left once the current turn settles. */
  get turned(): number {
    return this.controller.turnedCount;
  }

  get state(): BookState {
    return bookState(this.turned, this.book.leaves.length);
  }

  /** Turns one leaf forward (toward the back cover). False at the back cover. */
  next(): boolean {
    const ok = this.controller.turn(1);
    this.schedule();
    return ok;
  }

  /** Turns one leaf back (toward the front cover). False at the front cover. */
  prev(): boolean {
    const ok = this.controller.turn(-1);
    this.schedule();
    return ok;
  }

  /** Turns leaves until `turned` leaves lie on the left. */
  goTo(turned: number): void {
    this.controller.goTo(turned);
    this.schedule();
  }

  /** Opens the book at its first spread. */
  open(): void {
    this.goTo(Math.min(Math.max(this.turned, 1), this.book.leaves.length - 1));
  }

  /**
   * The journal model: `default` (pink) or `gray` (grey linen). Reflected to the `variant`
   * attribute. Anything else reads as `default`.
   */
  get variant(): JournalVariant {
    return parseVariant(this.getAttribute('variant')) ?? DEFAULT_VARIANT;
  }
  set variant(value: JournalVariant) {
    this.setAttribute('variant', value);
  }
  /** Closes the book on its front cover (default) or its back cover. */
  close(end: 'front' | 'back' = 'front'): void {
    this.goTo(end === 'front' ? 0 : this.book.leaves.length);
  }

  // --- Lifecycle --------------------------------------------------------------------------

  connectedCallback(): void {
    if (!this.hasAttribute('tabindex')) this.tabIndex = 0;
    if (!this.hasAttribute('role')) this.setAttribute('role', 'group');
    this.setAttribute('aria-roledescription', 'journal');
    this.updateLabel();
    if (!this.connectedOnce) {
      this.connectedOnce = true;
      this.book = this.buildBook();
      const start = this.getAttribute('start');
      const turned = start === 'open' ? 1 : start === 'closed-back' ? this.book.leaves.length : 0;
      this.controller = this.makeController(turned);
      this.loadAuthoredImages();
    }
    // Pages added, removed or changed later rebuild the book.
    this.childObserver = new MutationObserver(() => this.queueRebuild());
    this.childObserver.observe(this, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['src', 'paper', 'area', 'fit', 'blend', 'alt'],
    });

    // Before the listeners: the 2D fallback replaces the canvas.
    this.renderer ??= this.createRenderer();
    this.motionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)') ?? null;
    this.motionQuery?.addEventListener('change', this.onMotionChange);
    this.onMotionChange();

    this.input.addEventListener('pointerdown', this.onPointerDown);
    this.input.addEventListener('pointermove', this.onPointerMove);
    this.input.addEventListener('pointerup', this.onPointerUp);
    this.input.addEventListener('pointercancel', this.onPointerCancel);
    this.input.addEventListener('pointerleave', this.onPointerLeave);
    this.canvas.addEventListener('webglcontextlost', this.onContextLost);
    this.canvas.addEventListener('webglcontextrestored', this.onContextRestored);
    this.addEventListener('keydown', this.onKeyDown);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this);
    void this.start();
  }

  disconnectedCallback(): void {
    cancelAnimationFrame(this.frameRequest);
    this.frameRequest = 0;
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.childObserver?.disconnect();
    this.childObserver = null;
    this.motionQuery?.removeEventListener('change', this.onMotionChange);
    this.input.removeEventListener('pointerdown', this.onPointerDown);
    this.input.removeEventListener('pointermove', this.onPointerMove);
    this.input.removeEventListener('pointerup', this.onPointerUp);
    this.input.removeEventListener('pointercancel', this.onPointerCancel);
    this.input.removeEventListener('pointerleave', this.onPointerLeave);
    this.canvas.removeEventListener('webglcontextlost', this.onContextLost);
    this.canvas.removeEventListener('webglcontextrestored', this.onContextRestored);
    this.removeEventListener('keydown', this.onKeyDown);
    // Free GPU memory; a later reconnect creates a new context.
    this.renderer?.dispose();
    this.renderer = null;
    this.faceCanvases.clear();
    this.press = null;
  }

  attributeChangedCallback(name: string, oldValue: string | null, newValue: string | null): void {
    if (name === 'label') this.updateLabel();
    if (name === 'variant' && oldValue !== newValue) {
      if (newValue !== null && parseVariant(newValue) === null) {
        console.warn(`[coralynk-journal] unknown variant "${newValue}", using "${DEFAULT_VARIANT}"`);
      }
      void this.applyVariant();
    }
  }

  // --- Setup ------------------------------------------------------------------------------

  /** Pages from the `<journal-page>` children, or `null` when there are none. */
  private childPages(): PageSpec[] | null {
    const elements = Array.from(this.children).filter((c) => c.localName === 'journal-page');
    return elements.length === 0 ? null : elements.map(readPageElement);
  }

  private buildBook(): Book {
    const pages = this.assignedPages ?? this.childPages();
    return pages === null ? SAMPLE_BOOK : bookFromPages(pages);
  }

  private queueRebuild(): void {
    if (this.rebuildQueued || this.assignedPages !== null) return;
    this.rebuildQueued = true;
    queueMicrotask(() => {
      this.rebuildQueued = false;
      this.rebuild();
    });
  }

  /** Replaces the book's content, keeping the reader near the same place. */
  private rebuild(): void {
    this.book = this.buildBook();
    const turned = Math.min(this.controller.turnedCount, this.book.leaves.length);
    this.controller = this.makeController(turned);
    this.onMotionChange();
    this.faceCanvases.clear();
    this.renderer?.clearTextures();
    this.loadAuthoredImages();
    this.announce();
    this.schedule();
  }

  /** Starts loading every page image not loaded yet. Each page repaints when its image arrives. */
  private loadAuthoredImages(): void {
    for (const src of imageSources(this.book)) {
      if (this.authoredImages.has(src)) continue;
      const img = new Image();
      // WebGL can only read cross-origin images served with CORS.
      img.crossOrigin = 'anonymous';
      img.decoding = 'async';
      const entry = { img, ready: false };
      this.authoredImages.set(src, entry);
      img.src = src;
      img
        .decode()
        .then(() => {
          entry.ready = true;
          for (const id of facesUsing(this.book, src)) {
            this.faceCanvases.delete(id);
            this.renderer?.invalidate(id);
          }
          this.schedule();
        })
        .catch(() => {
          console.warn(`[coralynk-journal] could not load page image ${src}; the page stays blank`);
        });
    }
  }

  private authoredImage(src: string): HTMLImageElement | null {
    const entry = this.authoredImages.get(src);
    return entry?.ready ? entry.img : null;
  }

  private makeController(turned: number): TurnController {
    const leaves = this.book.leaves;
    return new TurnController(
      {
        leafCount: leaves.length,
        leaf: (i) => {
          const frame = leafFrame(leaves[i]);
          return { size: frame.size, top: frame.top, isCover: leaves[i].kind === 'cover' };
        },
        onTurned: (t) => this.onTurned(t),
      },
      turned,
    );
  }

  private createRenderer(): Renderer | null {
    // A canvas keeps the context type it was first given, so a lost GL canvas is replaced.
    const gl = GlRenderer.create(this.canvas);
    if (gl !== null) return gl;
    const fresh = this.canvas.cloneNode() as HTMLCanvasElement;
    this.canvas.replaceWith(fresh);
    this.canvas = fresh;
    this.controller.reducedMotion = true;
    return CanvasRenderer.create(fresh);
  }

  private async start(): Promise<void> {
    if (this.started) {
      this.resize();
      return;
    }
    this.started = true;
    try {
      // The variant can change while the images load; load again until it settles.
      let variant: JournalVariant;
      do {
        variant = this.variant;
        const [images] = await Promise.all([loadImages(variant), loadFonts()]);
        this.images = images;
      } while (variant !== this.variant);
    } catch (error) {
      console.error('[coralynk-journal] could not load the journal assets', error);
      return;
    }
    this.resize();
    this.announce();
    this.canvas.classList.add('ready');
  }

  /** Swaps the covers for the current variant's, once its images are decoded. */
  private async applyVariant(): Promise<void> {
    // Before the first load finishes, `start` picks the variant up itself.
    if (this.images === null) return;
    const variant = this.variant;
    try {
      const images = await loadImages(variant);
      // A later change wins.
      if (variant !== this.variant) return;
      this.images = images;
      this.faceCanvases.clear();
      this.renderer?.clearTextures();
      this.schedule();
    } catch (error) {
      console.error(`[coralynk-journal] could not load the "${variant}" variant`, error);
    }
  }
  private resize(): void {
    const rect = this.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const width = Math.round(((rect.width * CANVAS_VIEW.width) / SCENE.width) * dpr);
    const height = Math.round(((rect.height * CANVAS_VIEW.height) / SCENE.height) * dpr);
    if (width !== this.pixelSize.width || height !== this.pixelSize.height) {
      this.canvas.width = width;
      this.canvas.height = height;
      this.pixelSize = { width, height };
    }
    // Paint faces at the resolution they are shown at.
    const wanted = clamp(width / CANVAS_VIEW.width, MIN_TEXTURE_SCALE, MAX_TEXTURE_SCALE);
    if (this.textureScale === 0 || wanted > this.textureScale * RESCALE_FACTOR || wanted < this.textureScale / (RESCALE_FACTOR * 1.6)) {
      this.textureScale = wanted;
      this.faceCanvases.clear();
      this.renderer?.clearTextures();
    }
    this.schedule();
  }

  // --- Frames -----------------------------------------------------------------------------

  private schedule(): void {
    if (this.frameRequest !== 0 || this.renderer === null) return;
    this.frameRequest = requestAnimationFrame(this.onFrame);
  }

  private readonly onFrame = (time: number): void => {
    this.frameRequest = 0;
    const dt = this.lastTime === 0 ? 1 / 60 : Math.min((time - this.lastTime) / 1000, 0.05);
    this.lastTime = time;
    const more = this.controller.step(dt);
    this.draw();
    if (more) this.schedule();
    else this.lastTime = 0;
  };

  private draw(): void {
    if (this.renderer === null || this.images === null || this.pixelSize.width === 0) return;
    this.renderer.render(this.frameDraw(), this.textureSource, this.pixelSize.width, this.pixelSize.height);
  }

  /** The book-frame rectangle shown by `rect` (the element's box or the canvas). */
  private view(rect: Rect): Rect {
    const shift = centringShift(this.controller.frame().position, this.book.leaves.length);
    return { ...rect, x: rect.x - shift };
  }

  private frameDraw(): FrameDraw {
    const frame = this.controller.frame();
    const turning = frame.turning;
    const layers = sceneLayers(this.book.leaves, frame.turned, turning?.leaf ?? null);
    const ribbon = { texture: 'ribbon', rect: RIBBON_TAIL_RECT, flip: false, uvTop: RIBBON_TAIL_RECT.uvTop };
    let fold: FrameDraw['fold'] = null;
    if (turning !== null) {
      const leaf = this.book.leaves[turning.leaf];
      const f = leafFrame(leaf);
      fold = {
        front: leaf.front,
        back: leaf.back,
        origin: { x: 0, y: f.top },
        size: f.size,
        grab: turning.grab,
        drive: turning.drive,
        isCover: leaf.kind === 'cover',
      };
    }
    return { view: this.view(CANVAS_VIEW), shadows: layers.restingRects, flat: [ribbon, ...layers.flat], fold };
  }

  private readonly textureSource: TextureSource = {
    get: (id: string) => {
      const images = this.images!;
      if (id === 'ribbon') return images.ribbon;
      const cached = this.faceCanvases.get(id);
      if (cached) {
        // Most recently used last.
        this.faceCanvases.delete(id);
        this.faceCanvases.set(id, cached);
        return cached;
      }
      const canvas = paintFace(this.book, id, images, (src) => this.authoredImage(src), this.textureScale);
      // The GL renderer keeps its own textures; the 2D fallback draws these canvases every frame.
      if (this.renderer instanceof CanvasRenderer) {
        if (this.faceCanvases.size >= FACE_CANVAS_CACHE) {
          this.faceCanvases.delete(this.faceCanvases.keys().next().value as string);
        }
        this.faceCanvases.set(id, canvas);
      }
      return canvas;
    },
  };

  // --- Input ------------------------------------------------------------------------------

  /** A pointer position in book units. */
  private bookPoint(event: PointerEvent): Vec {
    const rect = this.input.getBoundingClientRect();
    const v = this.view(SCENE);
    return {
      x: v.x + ((event.clientX - rect.left) / rect.width) * v.width,
      y: v.y + ((event.clientY - rect.top) / rect.height) * v.height,
    };
  }

  private readonly onPointerDown = (event: PointerEvent): void => {
    if (this.images === null || this.press !== null) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const p = this.bookPoint(event);
    const hit = this.controller.hitLeaf(p);
    if (hit === null || !this.controller.beginDrag(p)) return;
    this.press = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      time: event.timeStamp,
      direction: hit.direction,
      samples: [{ x: event.clientX, t: event.timeStamp }],
    };
    try {
      this.input.setPointerCapture(event.pointerId);
    } catch {
      // Synthetic events have no active pointer to capture.
    }
    this.input.classList.add('dragging');
    this.schedule();
  };

  private readonly onPointerMove = (event: PointerEvent): void => {
    if (this.images === null) return;
    const press = this.press;
    if (press !== null && event.pointerId === press.id) {
      press.samples.push({ x: event.clientX, t: event.timeStamp });
      while (press.samples.length > 2 && event.timeStamp - press.samples[0].t > 100) press.samples.shift();
      this.controller.drag(this.bookPoint(event));
      this.schedule();
      return;
    }
    if (press !== null || event.pointerType !== 'mouse') return;
    const p = this.bookPoint(event);
    this.input.classList.toggle('can-turn', this.controller.hitLeaf(p) !== null);
    this.controller.hover(p);
    this.schedule();
  };

  private readonly onPointerUp = (event: PointerEvent): void => {
    const press = this.press;
    if (press === null || event.pointerId !== press.id) return;
    this.press = null;
    this.input.classList.remove('dragging');
    const moved = Math.hypot(event.clientX - press.x, event.clientY - press.y);
    const tap = moved <= TAP_SLOP && event.timeStamp - press.time <= TAP_MS;
    const first = press.samples[0];
    const span = (event.timeStamp - first.t) / 1000;
    const velocityX = span > 0 ? (event.clientX - first.x) / span : 0;
    // Without the fold (reduced motion, no WebGL), a swipe the way the page turns also turns it.
    const dx = event.clientX - press.x;
    const swiped = press.direction === 1 ? dx < -SWIPE_DISTANCE : dx > SWIPE_DISTANCE;
    const instant = this.controller.reducedMotion;
    this.controller.release(velocityX, { tap: tap || (instant && swiped), direction: press.direction });
    this.schedule();
  };

  private readonly onPointerCancel = (event: PointerEvent): void => {
    if (this.press === null || event.pointerId !== this.press.id) return;
    this.press = null;
    this.input.classList.remove('dragging');
    this.controller.release(0, { cancelled: true });
    this.schedule();
  };

  private readonly onPointerLeave = (event: PointerEvent): void => {
    if (event.pointerType !== 'mouse' || this.press !== null) return;
    this.input.classList.remove('can-turn');
    this.controller.hover(null);
    this.schedule();
  };

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    switch (event.key) {
      case 'ArrowRight':
      case 'PageDown':
        this.next();
        break;
      case 'ArrowLeft':
      case 'PageUp':
        this.prev();
        break;
      case 'Home':
        this.close('front');
        break;
      case 'End':
        this.close('back');
        break;
      default:
        return;
    }
    event.preventDefault();
  };

  private readonly onMotionChange = (): void => {
    const reduce = this.motionQuery?.matches ?? false;
    this.controller.reducedMotion = reduce || this.renderer instanceof CanvasRenderer;
  };

  private readonly onContextLost = (event: Event): void => {
    event.preventDefault();
    cancelAnimationFrame(this.frameRequest);
    this.frameRequest = 0;
    this.renderer = null;
  };

  private readonly onContextRestored = (): void => {
    this.renderer = GlRenderer.create(this.canvas);
    this.schedule();
  };

  // --- State ------------------------------------------------------------------------------

  private onTurned(turned: number): void {
    this.announce();
    const detail: JournalTurnDetail = { turned, state: bookState(turned, this.book.leaves.length) };
    this.dispatchEvent(new CustomEvent('journal-turn', { detail, bubbles: true, composed: true }));
  }

  private announce(): void {
    this.status.textContent = describeSpread(this.book, this.controller.turnedCount);
  }

  private updateLabel(): void {
    this.setAttribute('aria-label', this.getAttribute('label') ?? 'Journal de Coralynk');
  }
}

/** Spoken description of what is visible after `turned` leaves. */
export function describeSpread(book: Book, turned: number): string {
  const n = book.leaves.length;
  if (turned <= 0) return 'Journal cerrado: portada. Usa las flechas para abrirlo.';
  if (turned >= n) return 'Journal cerrado: contraportada.';
  const visible = [book.leaves[turned - 1].back, book.leaves[turned].front]
    .map((id) => ({ number: pageNumber(id), face: book.faces.get(id) }))
    .filter((p) => p.number !== null && p.number <= book.pageCount);
  if (visible.length === 0) return turned === n - 1 ? 'Final del journal.' : 'Journal abierto.';
  const numbers = visible.map((p) => p.number).join(' y ');
  const label = visible.length === 2 ? 'Páginas' : 'Página';
  const alts = visible
    .map((p) => (p.face?.kind === 'authored' ? p.face.alt?.trim() : undefined))
    .filter((a): a is string => !!a)
    .map((a) => (/[.!?…]$/.test(a) ? a : `${a}.`));
  return [`${label} ${numbers} de ${book.pageCount}.`, ...alts].join(' ');
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(Math.max(v, lo), hi);
}
