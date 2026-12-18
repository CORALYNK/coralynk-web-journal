/**
 * Pure decisions of a page turn (issue #76, `journal-page-fold` design, "Pure release logic"):
 * which axis a pan locks to, which way it turns, whether a release commits, the rubber band
 * at the ends, the path the prev / next buttons play, and the index a turn settles on.
 *
 * Every function is a worklet so gesture callbacks can call it on the UI thread.
 */
import { type SheetSize, type Vec } from './foldGeometry';
export type Axis = 'horizontal' | 'vertical';
/**
 * Distance (in points) an upward swipe must travel before it is treated as an Exit_Action
 * (journal-reader Req 2.1, D4).
 */
export declare const EXIT_SWIPE_THRESHOLD = 20;
/** Horizontal distance (in points) a release-only swipe must travel to change page (web). */
export declare const PAGE_SWIPE_THRESHOLD = 50;
/** An upward swipe past the threshold exits Read_Mode (journal-reader Req 2.1, D4). */
export declare function shouldExitOnPan(translationY: number, threshold?: number): boolean;
export type SwipeAction = 'exit' | 'next' | 'prev' | null;
/**
 * Maps a finished pan to a reader action, for the release-only swipe on web. The dominant
 * axis wins; a left swipe goes to the older page (next), a right swipe to the newer page
 * (prev), an upward swipe exits.
 */
export declare function resolveSwipe(translationX: number, translationY: number): SwipeAction;
/** `1`: Forward_Turn, toward the older page. `-1`: Backward_Turn, toward the newer page. */
export type Direction = 1 | -1;
export type Outcome = 'commit' | 'fallBack';
/** The axis with the larger translation wins; a tie counts as horizontal. */
export declare function lockAxis(translationX: number, translationY: number): Axis;
/**
 * The turn a touch starts, from where it lands (issue #76). A touch on the right half of the
 * sheet grabs its outer edge and turns forward, toward the older page, like the right-hand page
 * of a book. A touch on the left half grabs the page that lies turned over the spine and turns
 * back, toward the newer page. The direction the finger then moves does not matter: dragging
 * the wrong way just leaves the page where it is.
 */
export declare function directionForAnchor(anchorX: number, sheet: {
    x: number;
    width: number;
}): Direction;
export interface ReleaseInput {
    readonly direction: Direction;
    /** Turn_Progress when the turn started: 0 for a Forward_Turn, 1 for a Backward_Turn. */
    readonly startProgress: number;
    /** Turn_Progress at release. */
    readonly progress: number;
    /** Horizontal finger velocity at release, in points per second. */
    readonly velocityX: number;
    /** False when there is no page in the turn direction. */
    readonly canTurn: boolean;
    readonly flingVelocity: number;
    readonly commitFraction: number;
}
/**
 * Commit or fall back. A fling decides by its direction alone; otherwise the distance turned
 * decides. Never commits when there is no page to turn to.
 */
export declare function decideRelease(input: ReleaseInput): Outcome;
/**
 * Rubber_Band shift for a drag of `dx` with no page to turn to: about `dx` for small drags,
 * never reaching `limit`.
 */
export declare function rubberBand(dx: number, limit: number): number;
/**
 * Easing of a button turn: quick start so the page reacts to the press, soft end. The caller
 * animates time linearly, so this is the only easing applied.
 */
export declare function turnEase(t: number): number;
/**
 * A point of the button turn's path, for a Grab_Point at the bottom corner `(W, H)`, at
 * `s` in `[0, 1]` along it: from `(W, H)` to `(-W, H)` along an arc that lifts the corner by
 * `lift * H`, so the page curls diagonally from the corner.
 */
export declare function turnPathPoint(s: number, size: SheetSize, lift: number): Vec;
/**
 * The Drive_Point of a button turn at time `t` in `[0, 1]`. A Forward_Turn follows the path
 * from `(W, H)` to `(-W, H)`. A Backward_Turn follows the same points in reverse, with the
 * same easing, so it also starts quickly. Callers animate `t` from 0 to 1 in both directions.
 */
export declare function defaultTurnPath(t: number, size: SheetSize, direction: Direction, lift: number): Vec;
/** The index a turn from `currentIndex` settles on. */
export declare function settleTarget(currentIndex: number, direction: Direction, outcome: Outcome): number;
