/**
 * Entry point. Importing the bundle registers `<coralynk-journal>` and `<journal-page>`.
 *
 *   <script type="module" src="coralynk-journal.js"></script>
 *   <coralynk-journal start="closed-front">
 *     <journal-page src="pages/01.png"></journal-page>
 *   </coralynk-journal>
 */
import { CoralynkJournalElement } from './JournalElement';
import { JournalPageElement } from './JournalPageElement';

export { CoralynkJournalElement, describeSpread, type JournalTurnDetail } from './JournalElement';
export { JournalPageElement } from './JournalPageElement';
export type { BookState } from './book/model';
export type { PageSpec, Paper } from './book/content';

if (typeof customElements !== 'undefined') {
  if (!customElements.get(JournalPageElement.tagName)) customElements.define(JournalPageElement.tagName, JournalPageElement);
  if (!customElements.get(CoralynkJournalElement.tagName)) customElements.define(CoralynkJournalElement.tagName, CoralynkJournalElement);
}

declare global {
  interface HTMLElementTagNameMap {
    'coralynk-journal': CoralynkJournalElement;
    'journal-page': JournalPageElement;
  }
}
