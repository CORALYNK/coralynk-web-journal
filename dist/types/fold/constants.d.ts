/**
 * Tunable constants of the web page fold. The geometry and shading values are the app's
 * (coralynk-app `fold/foldConstants.ts`); timings are slower, because on a landing page the
 * turn is something to look at rather than a reading tool.
 */
/** Turn_Progress a release needs to commit without a fling (app value). */
export declare const COMMIT_FRACTION = 0.2;
/** Release speed, in CSS pixels per second, that decides a turn by its direction alone (app value). */
export declare const FLING_VELOCITY = 600;
/** Maximum Curl_Radius, as a fraction of the leaf width (app value). */
export declare const MAX_CURL_RADIUS_FRACTION = 0.08;
/** Below this distance between the Grab_Point and the Drive_Point, in book units, nothing is folded. */
export declare const FOLD_EPSILON = 0.5;
/** Height of a click turn's arc, as a fraction of the leaf height (app value). */
export declare const TURN_LIFT = 0.18;
/** Duration of a turn played by a click, a key or the API. */
export declare const PAGE_TURN_MS = 720;
export declare const COVER_TURN_MS = 950;
/** Duration of a turn queued behind another, so a run of presses or `goTo` is quick. */
export declare const QUEUED_TURN_MS = 380;
/** Turns remembered while one is playing. `goTo` may queue more. */
export declare const MAX_QUEUED_TURNS = 3;
/**
 * Release spring of the Drive_Point. The app uses mass 1, damping 28, stiffness 420 (about
 * 0.16 s); this is softer (about 0.4 s), close to critically damped.
 */
export declare const TURN_SPRING: {
    readonly mass: 1;
    readonly damping: 25;
    readonly stiffness: 170;
};
/** A press that moves less than this, in CSS pixels, and ends within TAP_MS is a click. */
export declare const TAP_SLOP = 6;
export declare const TAP_MS = 450;
/** Hover peel near an outer bottom corner: reach of the zone, and how far the corner lifts, as fractions of the leaf width. */
export declare const PEEL_ZONE = 0.2;
export declare const PEEL_LIFT = 0.075;
/** How much of the front shows through on the back of a page. Covers show none. */
export declare const SHOW_THROUGH = 0.06;
/** Shadow on whatever lies under the leaf along the fold. Widths are fractions of the leaf width. */
export declare const UNDER_SHADOW_ALPHA = 0.35;
export declare const UNDER_SHADOW_WIDTH = 0.06;
/** Shadow under the curl, on the front of the turning leaf. */
export declare const CURL_SHADOW_ALPHA = 0.25;
export declare const CURL_SHADOW_WIDTH = 0.03;
/** Shadow of the folded part where it lies off the leaf. */
export declare const DROP_SHADOW_ALPHA = 0.25;
export declare const DROP_SHADOW_SOFTNESS = 0.04;
/** Shadow a lifted cover casts on the book and the table. Covers turn rigidly (fold/hinge.ts). */
export declare const COVER_SHADOW_ALPHA = 0.3;
/** How far a cover lifts on hover, relative to a page's PEEL_LIFT. */
export declare const COVER_PEEL_FACTOR = 0.3;
/** Shadow under the book on the page behind it, in book units. */
export declare const BOOK_SHADOW: {
    readonly alpha: 0.2;
    readonly blur: 60;
    readonly offsetY: 28;
};
