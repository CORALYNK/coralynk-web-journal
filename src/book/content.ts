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

export type Block =
  | { readonly type: 'date'; readonly text: string }
  | { readonly type: 'title'; readonly text: string }
  | { readonly type: 'text'; readonly text: string }
  | { readonly type: 'list'; readonly items: readonly string[] }
  | { readonly type: 'quote'; readonly text: string };

/** The base page an authored image is drawn on. */
export type Paper =
  /** The printed Coralynk page: dot grid and the sparkles in the top corner. */
  | 'dotted'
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

export type Face =
  | { readonly kind: 'image'; readonly image: 'coverFront' | 'coverBack' | 'bookBody' }
  | { readonly kind: 'endpaper'; readonly end: 'front' | 'back' }
  | { readonly kind: 'title-page' }
  | {
      readonly kind: 'page';
      readonly blocks: readonly Block[];
      readonly decoration?: 'tree' | 'heart';
    }
  | {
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

const FIXED_FACES: [string, Face][] = [
  ['book-body', { kind: 'image', image: 'bookBody' }],
  ['cover-front', { kind: 'image', image: 'coverFront' }],
  ['cover-back', { kind: 'image', image: 'coverBack' }],
  ['endpaper-front', { kind: 'endpaper', end: 'front' }],
  ['endpaper-back', { kind: 'endpaper', end: 'back' }],
];

/** Builds the leaves for `pages` page faces: covers outside, pages two per leaf. */
function assemble(pageFaces: readonly Face[]): Book {
  const faces = new Map<string, Face>(FIXED_FACES);
  pageFaces.forEach((face, i) => faces.set(`page-${i + 1}`, face));
  // An odd count gets a blank left-hand page so every leaf has two sides.
  let count = pageFaces.length;
  if (count % 2 === 1) {
    count += 1;
    faces.set(`page-${count}`, { kind: 'authored', paper: 'dotted', image: null });
  }
  const leaves: Leaf[] = [{ kind: 'cover', front: 'cover-front', back: 'endpaper-front' }];
  for (let p = 1; p < count; p += 2) leaves.push({ kind: 'page', front: `page-${p}`, back: `page-${p + 1}` });
  leaves.push({ kind: 'cover', front: 'endpaper-back', back: 'cover-back' });
  return { leaves, faces, pageCount: pageFaces.length };
}

/** A book of authored pages. With no pages it is just the covers and endpapers. */
export function bookFromPages(pages: readonly PageSpec[]): Book {
  return assemble(
    pages.map((p) => ({
      kind: 'authored',
      paper: p.paper ?? 'dotted',
      alt: p.alt,
      image:
        p.src === undefined || p.src === ''
          ? null
          : { src: p.src, area: p.area ?? 'writing', fit: p.fit ?? 'contain', blend: p.blend ?? 'multiply' },
    })),
  );
}

/** The built-in sample: a title page and seven placeholder pages. */
export const SAMPLE_BOOK: Book = assemble([
  { kind: 'title-page' },
  {
    kind: 'page',
    decoration: 'tree',
    blocks: [
      { type: 'date', text: '20 de julio, 2025' },
      {
        type: 'text',
        text: 'Hoy fue un día tranquilo. Caminé un rato por el campus y me senté bajo el árbol de siempre. Me ayudó a despejar la mente.',
      },
    ],
  },
  {
    kind: 'page',
    blocks: [
      { type: 'date', text: '22 de julio, 2025' },
      { type: 'title', text: 'Hoy agradezco' },
      {
        type: 'list',
        items: ['Una conversación larga con mamá', 'El café de la mañana', 'Terminar lo que empecé', 'Un rato de sol en la ventana'],
      },
    ],
  },
  {
    kind: 'page',
    blocks: [
      { type: 'date', text: '25 de julio, 2025' },
      { type: 'title', text: 'Respirar' },
      {
        type: 'text',
        text: 'Probé inhalar cuatro segundos, sostener y soltar despacio. El pecho se sintió más ligero y el día, más amable.',
      },
    ],
  },
  {
    kind: 'page',
    blocks: [
      { type: 'date', text: '28 de julio, 2025' },
      { type: 'title', text: 'Lo que siento' },
      {
        type: 'text',
        text: 'Siento nervios por la presentación, pero también ilusión. Está bien sentir las dos cosas a la vez.',
      },
    ],
  },
  { kind: 'page', blocks: [] },
  {
    kind: 'page',
    blocks: [
      { type: 'date', text: '2 de agosto, 2025' },
      { type: 'title', text: 'Pequeños pasos' },
      { type: 'text', text: 'Hoy no hice todo, pero hice algo. Eso también cuenta.' },
    ],
  },
  { kind: 'page', decoration: 'heart', blocks: [{ type: 'quote', text: 'A veces lo simple es suficiente.' }] },
]);

/** Whether a face is seen on the left (a leaf's back), so its spine is on its right edge. */
export function isBackFace(book: Book, id: string): boolean {
  return book.leaves.some((leaf) => leaf.back === id);
}

/** The page number of a face, or `null` for covers and endpapers. */
export function pageNumber(id: string): number | null {
  const m = /^page-(\d+)$/.exec(id);
  return m ? Number(m[1]) : null;
}

/** Every image source the book's pages use. */
export function imageSources(book: Book): string[] {
  const sources = new Set<string>();
  for (const face of book.faces.values()) if (face.kind === 'authored' && face.image) sources.add(face.image.src);
  return [...sources];
}

/** Ids of the faces that draw `src`. */
export function facesUsing(book: Book, src: string): string[] {
  const ids: string[] = [];
  for (const [id, face] of book.faces) if (face.kind === 'authored' && face.image?.src === src) ids.push(id);
  return ids;
}
