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
import { type JournalVariant } from './assets';
import { type Book, type PageSpec } from './book/content';
import { type BookState } from './book/model';
export interface JournalTurnDetail {
    /** Leaves lying on the left: 0 closed on the front cover, `leafCount` closed on the back. */
    readonly turned: number;
    readonly state: BookState;
}
export declare class CoralynkJournalElement extends HTMLElement {
    static readonly tagName = "coralynk-journal";
    static get observedAttributes(): string[];
    private canvas;
    /** Receives pointer input; covers the element's box. */
    private readonly input;
    private readonly status;
    private renderer;
    private images;
    private controller;
    private resizeObserver;
    private motionQuery;
    private frameRequest;
    private lastTime;
    private pixelSize;
    private textureScale;
    private readonly faceCanvases;
    private press;
    private started;
    private connectedOnce;
    private book;
    /** Pages set with the `pages` property; they take precedence over `<journal-page>` children. */
    private assignedPages;
    private childObserver;
    private rebuildQueued;
    private readonly authoredImages;
    constructor();
    /** Number of leaves, covers included. `turned` goes from 0 to this. */
    get leafCount(): number;
    /**
     * The authored pages, in reading order. Setting it replaces the `<journal-page>` children as
     * the source of pages; set `null` to go back to them.
     */
    get pages(): readonly PageSpec[] | null;
    set pages(value: readonly PageSpec[] | null);
    /** Leaves lying on the left once the current turn settles. */
    get turned(): number;
    get state(): BookState;
    /** Turns one leaf forward (toward the back cover). False at the back cover. */
    next(): boolean;
    /** Turns one leaf back (toward the front cover). False at the front cover. */
    prev(): boolean;
    /** Turns leaves until `turned` leaves lie on the left. */
    goTo(turned: number): void;
    /** Opens the book at its first spread. */
    open(): void;
    /**
     * The journal model: `default` (pink) or `gray` (grey linen). Reflected to the `variant`
     * attribute. Anything else reads as `default`.
     */
    get variant(): JournalVariant;
    set variant(value: JournalVariant);
    /** Closes the book on its front cover (default) or its back cover. */
    close(end?: 'front' | 'back'): void;
    connectedCallback(): void;
    disconnectedCallback(): void;
    attributeChangedCallback(name: string, oldValue: string | null, newValue: string | null): void;
    /** Pages from the `<journal-page>` children, or `null` when there are none. */
    private childPages;
    private buildBook;
    private queueRebuild;
    /** Replaces the book's content, keeping the reader near the same place. */
    private rebuild;
    /** Starts loading every page image not loaded yet. Each page repaints when its image arrives. */
    private loadAuthoredImages;
    private authoredImage;
    private makeController;
    private createRenderer;
    private start;
    /** Swaps the covers for the current variant's, once its images are decoded. */
    private applyVariant;
    private resize;
    private schedule;
    private readonly onFrame;
    private draw;
    /** The book-frame rectangle shown by `rect` (the element's box or the canvas). */
    private view;
    private frameDraw;
    private readonly textureSource;
    /** A pointer position in book units. */
    private bookPoint;
    private readonly onPointerDown;
    private readonly onPointerMove;
    private readonly onPointerUp;
    private readonly onPointerCancel;
    private readonly onPointerLeave;
    private readonly onKeyDown;
    private readonly onMotionChange;
    private readonly onContextLost;
    private readonly onContextRestored;
    private onTurned;
    private announce;
    private updateLabel;
}
/** Spoken description of what is visible after `turned` leaves. */
export declare function describeSpread(book: Book, turned: number): string;
