/**
 * Images and fonts, inlined into the bundle as data URLs by esbuild. The files come from
 * scripts/build-assets.sh (assets/generated/) and assets/drawn/.
 */
import bookBody from '../assets/generated/book-body.webp';
import coverBack from '../assets/generated/cover-back.webp';
import coverBoard from '../assets/generated/cover-board.webp';
import coverFront from '../assets/generated/cover-front.webp';
import lavishlyYours from '../assets/generated/lavishly-yours.woff2';
import logoHeart from '../assets/generated/logo-heart.webp';
import monda from '../assets/generated/monda.woff2';
import pageSheet from '../assets/generated/page-sheet.webp';
import ribbon from '../assets/generated/ribbon.webp';
import tree from '../assets/generated/tree.webp';
import wordmark from '../assets/generated/wordmark.webp';
import sparkles from '../assets/drawn/sparkles.svg';

export const IMAGE_URLS = {
  bookBody,
  coverBack,
  coverBoard,
  coverFront,
  logoHeart,
  pageSheet,
  ribbon,
  sparkles,
  tree,
  wordmark,
} as const;

export type ImageName = keyof typeof IMAGE_URLS;
export type Images = Record<ImageName, HTMLImageElement>;

/** Font families registered by `loadFonts`, scoped to avoid clashing with the host page. */
export const HAND_FONT = 'CoralynkJournalHand';
export const SANS_FONT = 'CoralynkJournalSans';

let images: Promise<Images> | null = null;
let fonts: Promise<void> | null = null;

/** Decodes every image once per page, shared by all journal elements. */
export function loadImages(): Promise<Images> {
  images ??= Promise.all(
    (Object.keys(IMAGE_URLS) as ImageName[]).map(async (name) => {
      const img = new Image();
      img.decoding = 'async';
      img.src = IMAGE_URLS[name];
      await img.decode();
      return [name, img] as const;
    }),
  ).then((entries) => Object.fromEntries(entries) as Images);
  return images;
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
