/**
 * `<journal-page>`: one page of a `<coralynk-journal>`, written as a child of it. It renders
 * nothing itself; the journal reads its attributes and draws the page.
 *
 *   <coralynk-journal>
 *     <journal-page src="pages/01.png" alt="Lista de gratitud"></journal-page>
 *     <journal-page src="pages/02.png" fit="cover" blend="normal"></journal-page>
 *     <journal-page></journal-page>   <!-- a blank dotted page -->
 *   </coralynk-journal>
 *
 * Attributes (all optional):
 * - `src`: the image drawn over the page. Without it the page is blank.
 * - `paper`: `dotted` (default; dot grid and sparkles, as printed) or `plain` (bare sheet).
 * - `area`: `writing` (default; inside the margins) or `sheet` (the whole page).
 * - `fit`: `contain` (default), `cover` or `fill`.
 * - `blend`: `multiply` (default; white becomes transparent) or `normal`.
 * - `alt`: what the page shows, read to screen readers when it is open.
 */
import type { PageSpec } from './book/content';
/** Renders nothing: the journal's shadow root has no slot, so its children are not shown. */
export declare class JournalPageElement extends HTMLElement {
    static readonly tagName = "journal-page";
}
/** The page described by a `<journal-page>` element. Invalid values fall back to the default. */
export declare function readPageElement(el: Element): PageSpec;
