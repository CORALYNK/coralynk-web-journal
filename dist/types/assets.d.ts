export declare const IMAGE_URLS: {
    readonly bookBody: string;
    readonly coverBack: string;
    readonly coverBoard: string;
    readonly coverFront: string;
    readonly logoHeart: string;
    readonly pageSheet: string;
    readonly ribbon: string;
    readonly sparkles: string;
    readonly tree: string;
    readonly wordmark: string;
};
export type ImageName = keyof typeof IMAGE_URLS;
export type Images = Record<ImageName, HTMLImageElement>;
/** Font families registered by `loadFonts`, scoped to avoid clashing with the host page. */
export declare const HAND_FONT = "CoralynkJournalHand";
export declare const SANS_FONT = "CoralynkJournalSans";
/** Decodes every image once per page, shared by all journal elements. */
export declare function loadImages(): Promise<Images>;
/** Registers the handwriting and sans fonts with the document. Text falls back if they fail. */
export declare function loadFonts(): Promise<void>;
