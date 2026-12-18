// Vendored verbatim from coralynk-app src/presentation/components/journal/fold/turnRelease.ts (commit 315d546).
// Keep in sync with the app; the 'worklet' directives are plain strings here.
/**
 * Pure decisions of a page turn (issue #76, `journal-page-fold` design, "Pure release logic"):
 * which axis a pan locks to, which way it turns, whether a release commits, the rubber band
 * at the ends, the path the prev / next buttons play, and the index a turn settles on.
 *
 * Every function is a worklet so gesture callbacks can call it on the UI thread.
 */
import { clampDrivePoint, type SheetSize, type Vec } from './foldGeometry';

export type Axis = 'horizontal' | 'vertical';

/**
 * Distance (in points) an upward swipe must travel before it is treated as an Exit_Action
 * (journal-reader Req 2.1, D4).
 */
export const EXIT_SWIPE_THRESHOLD = 20;

/** Horizontal distance (in points) a release-only swipe must travel to change page (web). */
export const PAGE_SWIPE_THRESHOLD = 50;

/** An upward swipe past the threshold exits Read_Mode (journal-reader Req 2.1, D4). */
export function shouldExitOnPan(translationY: number, threshold?: number): boolean {
  'worklet';
  // The fallback lives in the body, not in a default parameter: the worklets plugin
  // unpacks captured variables at the top of the body, after default parameters have run,
  // so on the UI runtime `threshold = EXIT_SWIPE_THRESHOLD` throws a ReferenceError.
  return translationY < -(threshold ?? EXIT_SWIPE_THRESHOLD);
}

export type SwipeAction = 'exit' | 'next' | 'prev' | null;

/**
 * Maps a finished pan to a reader action, for the release-only swipe on web. The dominant
 * axis wins; a left swipe goes to the older page (next), a right swipe to the newer page
 * (prev), an upward swipe exits.
 */
export function resolveSwipe(translationX: number, translationY: number): SwipeAction {
  'worklet';
  if (Math.abs(translationX) >= Math.abs(translationY)) {
    if (translationX <= -PAGE_SWIPE_THRESHOLD) return 'next';
    if (translationX >= PAGE_SWIPE_THRESHOLD) return 'prev';
    return null;
  }
  return shouldExitOnPan(translationY) ? 'exit' : null;
}

/** `1`: Forward_Turn, toward the older page. `-1`: Backward_Turn, toward the newer page. */
export type Direction = 1 | -1;

export type Outcome = 'commit' | 'fallBack';

/** The axis with the larger translation wins; a tie counts as horizontal. */
export function lockAxis(translationX: number, translationY: number): Axis {
  'worklet';
  return Math.abs(translationX) >= Math.abs(translationY) ? 'horizontal' : 'vertical';
}

/**
 * The turn a touch starts, from where it lands (issue #76). A touch on the right half of the
 * sheet grabs its outer edge and turns forward, toward the older page, like the right-hand page
 * of a book. A touch on the left half grabs the page that lies turned over the spine and turns
 * back, toward the newer page. The direction the finger then moves does not matter: dragging
 * the wrong way just leaves the page where it is.
 */
export function directionForAnchor(anchorX: number, sheet: { x: number; width: number }): Direction {
  'worklet';
  return anchorX >= sheet.x + sheet.width / 2 ? 1 : -1;
}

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
export function decideRelease(input: ReleaseInput): Outcome {
  'worklet';
  if (!input.canTurn) return 'fallBack';
  // Positive when the finger moves the way the page turns.
  const along = -input.direction * input.velocityX;
  if (along >= input.flingVelocity) return 'commit';
  if (along <= -input.flingVelocity) return 'fallBack';
  return Math.abs(input.progress - input.startProgress) >= input.commitFraction ? 'commit' : 'fallBack';
}

/**
 * Rubber_Band shift for a drag of `dx` with no page to turn to: about `dx` for small drags,
 * never reaching `limit`.
 */
export function rubberBand(dx: number, limit: number): number {
  'worklet';
  if (limit <= 0 || dx === 0) return 0;
  const magnitude = limit * (1 - 1 / (Math.abs(dx) / limit + 1));
  return dx < 0 ? -magnitude : magnitude;
}

/**
 * Easing of a button turn: quick start so the page reacts to the press, soft end. The caller
 * animates time linearly, so this is the only easing applied.
 */
export function turnEase(t: number): number {
  'worklet';
  const c = Math.min(Math.max(t, 0), 1);
  return 1 - (1 - c) * (1 - c);
}

/**
 * A point of the button turn's path, for a Grab_Point at the bottom corner `(W, H)`, at
 * `s` in `[0, 1]` along it: from `(W, H)` to `(-W, H)` along an arc that lifts the corner by
 * `lift * H`, so the page curls diagonally from the corner.
 */
export function turnPathPoint(s: number, size: SheetSize, lift: number): Vec {
  'worklet';
  const c = Math.min(Math.max(s, 0), 1);
  const grab = { x: size.width, y: size.height };
  const p = {
    x: size.width - 2 * size.width * c,
    y: size.height - lift * size.height * Math.sin(Math.PI * c),
  };
  return clampDrivePoint(p, grab, size);
}

/**
 * The Drive_Point of a button turn at time `t` in `[0, 1]`. A Forward_Turn follows the path
 * from `(W, H)` to `(-W, H)`. A Backward_Turn follows the same points in reverse, with the
 * same easing, so it also starts quickly. Callers animate `t` from 0 to 1 in both directions.
 */
export function defaultTurnPath(t: number, size: SheetSize, direction: Direction, lift: number): Vec {
  'worklet';
  const e = turnEase(t);
  return turnPathPoint(direction === 1 ? e : 1 - e, size, lift);
}

/** The index a turn from `currentIndex` settles on. */
export function settleTarget(currentIndex: number, direction: Direction, outcome: Outcome): number {
  'worklet';
  return outcome === 'commit' ? currentIndex + direction : currentIndex;
}
