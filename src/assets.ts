/**
 * Images and fonts, inlined into the bundle as data URLs by esbuild. The files come from
 * scripts/build-assets.sh (assets/generated/) and assets/drawn/.
 */
import defaultBackCover from '../assets/generated/variants/default/back-cover.webp';
import defaultBoard from '../assets/generated/variants/default/board.webp';
import defaultBookBody from '../assets/generated/variants/default/book-body.webp';
import defaultFrontCover from '../assets/generated/variants/default/front-cover.webp';
import grayBackCover from '../assets/generated/variants/gray/back-cover.webp';
import grayBoard from '../assets/generated/variants/gray/board.webp';
import grayBookBody from '../assets/generated/variants/gray/book-body.webp';
import grayFrontCover from '../assets/generated/variants/gray/front-cover.webp';
import lavishlyYours from '../assets/generated/lavishly-yours.woff2';
import logoHeart from '../assets/generated/logo-heart.webp';
import monda from '../assets/generated/monda.woff2';
import pageSheet from '../assets/generated/page-sheet.webp';
import ribbon from '../assets/generated/ribbon.webp';
import tree from '../assets/generated/tree.webp';
import wordmark from '../assets/generated/wordmark.webp';
import sparkles from '../assets/drawn/sparkles.svg';
/** Images every journal uses, whatever its variant. */
const SHARED_URLS = {
  logoHeart,
  pageSheet,
  ribbon,
  sparkles,
  tree,
  wordmark,
} as const;
/** The images that make up a journal model: its covers and the board around the pages. */
const VARIANT_URLS = {
  default: {
    bookBody: defaultBookBody,
    coverBack: defaultBackCover,
    coverBoard: defaultBoard,
    coverFront: defaultFrontCover,
  },
  gray: {
    bookBody: grayBookBody,
    coverBack: grayBackCover,
    coverBoard: grayBoard,
    coverFront: grayFrontCover,
  },
} as const;
/** Journal models, selected with the `variant` attribute or property. */
export type JournalVariant = keyof typeof VARIANT_URLS;
export const JOURNAL_VARIANTS = Object.keys(VARIANT_URLS) as readonly JournalVariant[];
export const DEFAULT_VARIANT: JournalVariant = 'default';
/** The variant a `variant` attribute value names, or `null` if it names none. */
export function parseVariant(value: string | null): JournalVariant | null {
  return (JOURNAL_VARIANTS as readonly string[]).includes(value ?? '') ? (value as JournalVariant) : null;
}
export type ImageName = keyof typeof SHARED_URLS | keyof (typeof VARIANT_URLS)[JournalVariant];
export type Images = Record<ImageName, HTMLImageElement>;
/** Font families registered by `loadFonts`, scoped to avoid clashing with the host page. */
export const HAND_FONT = 'CoralynkJournalHand';
export const SANS_FONT = 'CoralynkJournalSans';

let shared: Promise<Partial<Images>> | null = null;
const variants = new Map<JournalVariant, Promise<Partial<Images>>>();
let fonts: Promise<void> | null = null;
async function decodeAll(urls: Record<string, string>): Promise<Partial<Images>> {
  const entries = await Promise.all(
    Object.entries(urls).map(async ([name, url]) => {
      const img = new Image();
      img.decoding = 'async';
      img.src = url;
      await img.decode();
      return [name, img] as const;
    }),
  );
  return Object.fromEntries(entries);
}
/**
 * Decodes the shared images and the images of one variant. Each set is decoded once per page and
 * shared by all journal elements, so switching back to a variant already shown is instant.
 */
export async function loadImages(variant: JournalVariant = DEFAULT_VARIANT): Promise<Images> {
  shared ??= decodeAll(SHARED_URLS);
  let own = variants.get(variant);
  if (own === undefined) {
    own = decodeAll(VARIANT_URLS[variant]);
    // A failed load is not kept, so a later attempt can retry.
    own.catch(() => variants.delete(variant));
    variants.set(variant, own);
  }
  try {
    return { ...(await shared), ...(await own) } as Images;
  } catch (error) {
    shared = null;
    throw error;
  }
}
/** Registers the handwriting and sans fonts with the document. Text falls back if they fail. */
export function loadFonts(): Promise<void> {
  fonts ??= (async () => {
    if (typeof FontFace === 'undefined') return;
    const faces = [new FontFace(HAND_FONT, `url(${lavishlyYours})`), new FontFace(SANS_FONT, `url(${monda})`)];
    await Promise.all(
      faces.map(async (face) => {
        try {
          await face.load();
          document.fonts.add(face);
        } catch {
          // Leave the fallback font.
        }
      }),
    );
  })();
  return fonts;
}
