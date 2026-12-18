/**
 * Tunable constants of the web page fold. The geometry and shading values are the app's
 * (coralynk-app `fold/foldConstants.ts`); timings are slower, because on a landing page the
 * turn is something to look at rather than a reading tool.
 */

/** Turn_Progress a release needs to commit without a fling (app value). */
export const COMMIT_FRACTION = 0.2;
/** Release speed, in CSS pixels per second, that decides a turn by its direction alone (app value). */
export const FLING_VELOCITY = 600;
/** Maximum Curl_Radius, as a fraction of the leaf width (app value). */
export const MAX_CURL_RADIUS_FRACTION = 0.08;
/** Below this distance between the Grab_Point and the Drive_Point, in book units, nothing is folded. */
export const FOLD_EPSILON = 0.5;
/** Height of a click turn's arc, as a fraction of the leaf height (app value). */
export const TURN_LIFT = 0.18;

/** Duration of a turn played by a click, a key or the API. */
export const PAGE_TURN_MS = 720;
export const COVER_TURN_MS = 950;
/** Duration of a turn queued behind another, so a run of presses or `goTo` is quick. */
export const QUEUED_TURN_MS = 380;
/** Turns remembered while one is playing. `goTo` may queue more. */
export const MAX_QUEUED_TURNS = 3;

/**
 * Release spring of the Drive_Point. The app uses mass 1, damping 28, stiffness 420 (about
 * 0.16 s); this is softer (about 0.4 s), close to critically damped.
 */
export const TURN_SPRING = { mass: 1, damping: 25, stiffness: 170 } as const;

/** A press that moves less than this, in CSS pixels, and ends within TAP_MS is a click. */
export const TAP_SLOP = 6;
export const TAP_MS = 450;

/** Hover peel near an outer bottom corner: reach of the zone, and how far the corner lifts, as fractions of the leaf width. */
export const PEEL_ZONE = 0.2;
export const PEEL_LIFT = 0.075;

/** How much of the front shows through on the back of a page. Covers show none. */
export const SHOW_THROUGH = 0.06;
/** Shadow on whatever lies under the leaf along the fold. Widths are fractions of the leaf width. */
export const UNDER_SHADOW_ALPHA = 0.35;
export const UNDER_SHADOW_WIDTH = 0.06;
/** Shadow under the curl, on the front of the turning leaf. */
export const CURL_SHADOW_ALPHA = 0.25;
export const CURL_SHADOW_WIDTH = 0.03;
/** Shadow of the folded part where it lies off the leaf. */
export const DROP_SHADOW_ALPHA = 0.25;
export const DROP_SHADOW_SOFTNESS = 0.04;

/** Shadow a lifted cover casts on the book and the table. Covers turn rigidly (fold/hinge.ts). */
export const COVER_SHADOW_ALPHA = 0.3;
/** How far a cover lifts on hover, relative to a page's PEEL_LIFT. */
export const COVER_PEEL_FACTOR = 0.3;

/** Shadow under the book on the page behind it, in book units. */
export const BOOK_SHADOW = { alpha: 0.2, blur: 60, offsetY: 28 } as const;
