/**
 * The page turn state machine, without DOM or GL: the element feeds it pointer input in book
 * coordinates and calls `step(dt)` every animation frame; the renderer reads `frame()`.
 *
 * It follows the app's gesture (`fold/usePageTurn.ts`) adapted to an open spread:
 *
 * - A press on the right-hand side grabs the leaf on top there at the press height and turns it
 *   forward; a press on the left grabs the leaf lying turned there and turns it back. The app
 *   multiplies a backward drag by 2 because the previous page is off screen; here it lies
 *   visible on the left, so the leaf follows the pointer one to one.
 * - On release, the app's `decideRelease` commits or falls back and a spring carries the
 *   Drive_Point to the flat or the fully turned position.
 * - A click (or `turn()`) plays the app's button path from the outer bottom corner. Turns asked
 *   for while one plays are queued and play faster.
 * - Hovering near an outer bottom corner lifts it a little, to show the page can be turned.
 * - Covers are rigid. They use the same Drive_Point, read by the renderer as the board's angle
 *   (`hinge.ts`); their click path is linear in angle and their hover lift is small.
 */
import { type SheetSize, type Vec } from './foldGeometry';
import { type Direction } from './turnRelease';
export interface TurnLeafInfo {
    readonly size: SheetSize;
    /** Top of the leaf in the book frame; local `y` is book `y` minus this. */
    readonly top: number;
    readonly isCover: boolean;
}
/** What is turning, in the turning leaf's local coordinates. */
export interface TurningLeaf {
    readonly leaf: number;
    readonly grab: Vec;
    readonly drive: Vec;
}
export interface TurnFrame {
    /** Leaves lying on the left, not counting a turning leaf. */
    readonly turned: number;
    readonly turning: TurningLeaf | null;
    /** `turned` plus the turning leaf's progress, for the centring shift. */
    readonly position: number;
}
export interface TurnControllerOptions {
    readonly leafCount: number;
    readonly leaf: (index: number) => TurnLeafInfo;
    /** Called when a turn settles and `turned` changes. */
    readonly onTurned?: (turned: number) => void;
    /** Turns are instant: no fold, no peel. */
    readonly reducedMotion?: boolean;
}
export declare class TurnController {
    private readonly options;
    private turned;
    private active;
    private readonly queue;
    reducedMotion: boolean;
    constructor(options: TurnControllerOptions, turned?: number);
    get turnedCount(): number;
    get dragging(): boolean;
    frame(): TurnFrame;
    /** Which leaf a press at book point `p` would turn, and which way, or `null`. */
    hitLeaf(p: Vec): {
        leaf: number;
        direction: Direction;
    } | null;
    /** Starts a drag at book point `p`. Returns false when there is nothing to grab there. */
    beginDrag(p: Vec): boolean;
    /** Moves a drag to book point `p`. */
    drag(p: Vec): void;
    /**
     * Ends a drag. `velocityX` is in CSS pixels per second. With `tap`, the press counts as a
     * click and plays a full turn on the side pressed.
     */
    release(velocityX: number, options?: {
        tap?: boolean;
        cancelled?: boolean;
        direction?: Direction;
    }): void;
    /** Plays a turn: `1` forward (toward the back cover), `-1` back. Queued while one plays. */
    turn(direction: Direction): boolean;
    /** Turns until `turned` equals `target`, quickly. Replaces queued turns. */
    goTo(target: number): void;
    /** Hover at book point `p` (or `null` when the pointer leaves): lifts a corner near it. */
    hover(p: Vec | null): void;
    /** Advances animations by `dt` seconds. Returns true while more frames are needed. */
    step(dt: number): boolean;
    private peelAt;
    private startPath;
    /** The click path: the app's corner curl for pages, a turn linear in angle for covers. */
    private pathPoint;
    private finish;
    private setTurned;
    /** `turned` once the active turn settles in its current direction. */
    private settledTurned;
    private queued;
    private durationFor;
}
