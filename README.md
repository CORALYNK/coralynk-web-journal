# Coralynk journal for the web

`<coralynk-journal>` is a web component that shows the Coralynk journal as a two-sided book.
You can turn its pages by dragging or clicking, and it closes on its front cover and on its
back cover. Pages fold with the app's page fold shader (coralynk-app
`src/presentation/components/journal/fold/`), ported from SkSL to WebGL. The covers are
rigid boards that swing about the spine.

You author the pages as images drawn over the base blank page (see
[Authoring pages](#authoring-pages)). Without them, it shows built-in sample entries. It reads
no real data.

The bundle is a single JavaScript file of about 615 KB (445 KB gzipped, since the images are already compressed). Its own images and
fonts are inlined, so the only requests it makes are for your page images. It needs no
framework.

## Use it on a page

Copy `dist/coralynk-journal.js` next to the page and add:

```html
<script type="module" src="coralynk-journal.js"></script>

<coralynk-journal start="closed-front" style="max-width: 960px; margin: 0 auto"></coralynk-journal>
```

For a classic `<script>` without modules, use `dist/coralynk-journal.iife.js`. It also
registers the element and exposes `window.CoralynkJournal`.

The element fills its container's width. Its height follows from the open book's aspect ratio
(about 1.36 : 1). When the book is closed, it sits centred in the same box, and opening it
uses the full width.

**Leave room around it.** While a page curls, it can rise above and below the book. The
canvas therefore overflows the element by about 6% of its width on the sides, 14% of its
height on top and 8% below. A parent with `overflow: hidden` clips that overflow. Pointer
input stays inside the element's own box, so the overflow never blocks clicks on the page
around it.

### Journal attributes

| Attribute | Values | Default |
|-----------|--------|---------|
| `start`   | `closed-front`, `open` (first spread), `closed-back` | `closed-front` |
| `label`   | Accessible name | `Journal de Coralynk` |
| `variant` | The journal model: `default` (pink) or `gray` (grey linen). Unknown values use `default`. Can be changed at any time. | `default` |

### API

```js
const journal = document.querySelector('coralynk-journal');
journal.next();          // turn forward; false at the back cover
journal.prev();          // turn back; false at the front cover
journal.goTo(3);         // turn until 3 leaves lie on the left (0 to journal.leafCount)
journal.open();          // first spread
journal.close('front');  // or 'back'
journal.turned;          // leaves on the left once the current turn settles
journal.state;           // 'closed-front' | 'open' | 'closed-back'
journal.variant = 'gray'; // switch the model; same as the `variant` attribute

journal.addEventListener('journal-turn', (e) => {
  console.log(e.detail.turned, e.detail.state);
});
```

### Interaction

- Drag a page or a cover. Pages curl, and covers swing rigidly about the spine. A press on the right-hand side turns forward, a press on the left
  turns back. Releasing past 20% of the turn, or flinging, completes it. Otherwise the page
  falls back. These are the app's release rules (`turnRelease.ts`).
- Click a side to play a full turn. Clicks made during a turn are queued.
- With a mouse, hovering near a page's outer bottom corner lifts the corner a little.
- With focus on the element: ← / → or Page Up / Page Down turn pages. Home and End close the
  book on its front or back cover.
- Touch: horizontal drags turn pages, and vertical drags still scroll the page.
- `prefers-reduced-motion: reduce` turns pages instantly without the fold. Browsers without
  WebGL do the same and draw with the 2D canvas.

## Authoring pages

Write one `<journal-page>` per page inside the journal, in reading order:

```html
<coralynk-journal>
  <journal-page src="pages/01.png" alt="Una nube sonriente"></journal-page>
  <journal-page src="pages/02.png"></journal-page>
  <journal-page src="pages/03.jpg" area="sheet" fit="cover" blend="normal"></journal-page>
  <journal-page></journal-page> <!-- a blank page -->
</coralynk-journal>
```

Page 1 is the first right-hand page, facing the inside of the front cover. After that, even
pages are on the left and odd pages on the right. An odd number of pages gets a blank page at
the end. `demo/authored.html` shows each option.

| Attribute | Values | Default |
|-----------|--------|---------|
| `src`   | Image URL, relative to the page. Without it the page is blank. | |
| `paper` | `dotted`: the printed page, with dot grid and sparkles. `plain`: the bare sheet. | `dotted` |
| `area`  | `writing`: inside the margins. `sheet`: the whole page, to the edges. | `writing` |
| `fit`   | `contain` keeps the whole image, `cover` fills the area and crops, `fill` stretches. | `contain` |
| `blend` | `multiply` makes white transparent, so ink on white looks printed on the paper (the app draws scans this way). `normal` draws the image as it is. Use it for full-bleed art and transparent PNGs. | `multiply` |
| `alt`   | What the page shows. Screen readers hear it when the page is open. | |

The same thing from script, which replaces the children while it is set:

```js
journal.pages = [
  { src: 'pages/01.png', alt: 'Una nube sonriente' },
  { src: 'pages/03.jpg', area: 'sheet', fit: 'cover', blend: 'normal' },
  {},
];
journal.pages = null; // back to the <journal-page> children
```

Adding, removing or editing `<journal-page>` elements updates the book. Each page repaints as
soon as its image loads.

### Image sizes and templates

`templates/` has the base pages at the sheet's own resolution, 1400 × 2000 px. You can design
over them in any editor:

- `page-right.png`, `page-left.png`: the dotted paper. `page-*-plain.png` is the bare sheet.
- `guides-right.png`, `guides-left.png`: transparent overlays that mark the writing area and
  the spine side.

Export each page at one of these sizes:

- `area="writing"` (default): **1295 × 1900 px**. On a right-hand page the area starts at
  70, 50. On a left-hand page it is mirrored to 35, 50, so the wider margin is always on the
  spine side.
- `area="sheet"`: **1400 × 2000 px**. The outer corners are rounded, so keep content out of
  them. The spine side gets a soft shadow.

Images of another shape still work: `contain` centres them and `cover` crops them. Pages are
drawn at most about 1000 px wide, so larger files only add download time. With the default
`multiply`, export on a white background (or transparent) and leave out the paper: the base
page supplies it. Images from another origin need CORS headers, because WebGL cannot read
them otherwise. If an image fails to load, its page stays blank and the console logs a warning.

Run `node scripts/build-templates.mjs` (ImageMagick) to regenerate the templates if the page
assets change.

## Development

```sh
npm install
npm run dev          # rebuilds on change; demo on http://localhost:5173/demo/
npm run build        # dist/ (ESM, IIFE, .d.ts, font licences)
npm test             # book model and turn controller unit tests
npm run typecheck
npm run screenshots  # needs Firefox: drives the demo with real pointer input over WebDriver
                     # BiDi and saves a PNG per step to screenshots/ (NO_WEBGL=1 for the 2D path,
                     # PAGE=authored.html for the authoring demo)
```

### Layout of the source

- `src/fold/foldGeometry.ts`, `src/fold/turnRelease.ts`: vendored verbatim from the app. Keep
  them in sync.
- `src/gl/shaders.ts`: the fold shader in GLSL. It is the app's `PAGE_FOLD_SKSL`, changed so
  the back of a leaf shows its own page instead of the blank sheet mirrored. Also the hinge
  shader, which turns covers as rigid boards (`src/fold/hinge.ts`).
- `src/JournalPageElement.ts`, `src/book/content.ts`: authored pages and the sample book.
- `src/fold/turnController.ts`: the turn state machine (drag, release spring, click path,
  queue, hover peel), without DOM.
- `src/book/`: book geometry from `layout.json`, which faces are on screen for a state, the
  sample content, and the Canvas 2D painter that turns each face into a texture.
- `src/JournalElement.ts`: the custom element.

## Assets

`assets/source/` holds copies of the originals:

- `book-body.png`, `page-sheet.png`, `ribbon.png` and `layout.json` from
  `app/assets/images/journal-book/`
- `journal.png` from the app
- the logo files from `brand/Journal/`
- Lavishly Yours and Monda from the app's fonts (SIL OFL; licences in `dist/licenses/`)

`scripts/build-assets.sh` (ImageMagick and fonttools) produces `assets/generated/`. The
generated files are committed, so a normal build needs neither tool. It makes these adapted
images:

| File | What it is |
|------|------------|
| `variants/<variant>/book-body.webp` | The book body with square spine-side corners, so the two halves meet at the spine |
| `variants/<variant>/front-cover.webp` | Front cover, with the heart debossed and a hinge groove |
| `variants/<variant>/back-cover.webp` | Back cover, spine on the right |
| `variants/<variant>/board.webp` | Inside of a cover. Endpapers are painted over it |
| `tree.webp` | The tree and waves cut from `journal.png`, separated from the paper and dot grid by colour so they can go on any page |
| `logo-heart.webp`, `wordmark.webp` | Logo and wordmark for the endpapers and title page |
| `page-sheet.webp`, `ribbon.webp` | Scaled to the book's size |
| `*.woff2` | Latin subsets of the two fonts |

Each journal model (`variant`) has its own folder in `assets/generated/variants/` with the four
images above:

- `default`: pink board. The heart and the CORALYNK wordmark are debossed on the front cover and a small heart on the back.
- `gray`: grey linen. The heart is debossed on the front cover and the wordmark on the back. The weave is taken from a photo of the printed journal, `source/cover-photo.jpeg`. The photo is not committed: without it the script keeps the committed gray images, and with it the gray images are rebuilt.

To add a model, make a folder with those four files, import them in `src/assets.ts` and add the
name to `VARIANT_URLS`.

`assets/drawn/sparkles.svg` redraws the sparkles printed on the pages of `journal.png` as a
vector, in the brand purple and coral.
