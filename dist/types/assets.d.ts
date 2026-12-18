/** Images every journal uses, whatever its variant. */
declare const SHARED_URLS: {
    readonly logoHeart: string;
    readonly pageSheet: string;
    readonly ribbon: string;
    readonly sparkles: string;
    readonly tree: string;
    readonly wordmark: string;
};
/** The images that make up a journal model: its covers and the board around the pages. */
declare const VARIANT_URLS: {
    readonly default: {
        readonly bookBody: string;
        readonly coverBack: string;
        readonly coverBoard: string;
        readonly coverFront: string;
    };
    readonly gray: {
        readonly bookBody: string;
        readonly coverBack: string;
        readonly coverBoard: string;
        readonly coverFront: string;
    };
};
/** Journal models, selected with the `variant` attribute or property. */
export type JournalVariant = keyof typeof VARIANT_URLS;
export declare const JOURNAL_VARIANTS: readonly JournalVariant[];
export declare const DEFAULT_VARIANT: JournalVariant;
/** The variant a `variant` attribute value names, or `null` if it names none. */
export declare function parseVariant(value: string | null): JournalVariant | null;
export type ImageName = keyof typeof SHARED_URLS | keyof (typeof VARIANT_URLS)[JournalVariant];
export type Images = Record<ImageName, HTMLImageElement>;
/** Font families registered by `loadFonts`, scoped to avoid clashing with the host page. */
export declare const HAND_FONT = "CoralynkJournalHand";
export declare const SANS_FONT = "CoralynkJournalSans";
/**
 * Decodes the shared images and the images of one variant. Each set is decoded once per page and
 * shared by all journal elements, so switching back to a variant already shown is instant.
 */
export declare function loadImages(variant?: JournalVariant): Promise<Images>;
/** Registers the handwriting and sans fonts with the document. Text falls back if they fail. */
export declare function loadFonts(): Promise<void>;
export {};
