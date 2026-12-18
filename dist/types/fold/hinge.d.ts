/**
 * A cover is a rigid board: it turns about the spine without bending. Its angle comes from the
 * same Drive_Point the page fold uses, so the controller (drag, spring, click path) is shared:
 * the outer edge of the board, seen from above, is at `x = W cos θ`, which is where the
 * Drive_Point is.
 *
 * The renderer looks at the board from a camera above the spine, at distance `W / HINGE_PERSPECTIVE`,
 * so the lifted edge grows a little as it comes closer.
 */
import type { SheetSize, Vec } from './foldGeometry';
/** Leaf width divided by the camera's distance. Higher gives stronger perspective. */
export declare const HINGE_PERSPECTIVE = 0.15;
/** The cover's angle about the spine: `cos` 1 lying on the right, -1 lying on the left. */
export declare function hingeAngle(drive: Vec, size: SheetSize): {
    cos: number;
    sin: number;
};
/**
 * The Drive_Point of a cover turn at eased progress `e` in `[0, 1]` (0 lying on the right).
 * Linear in angle, so the board starts and ends a turn as smoothly as it moves in the middle.
 */
export declare function hingeDrivePoint(e: number, grab: Vec, size: SheetSize): Vec;
/**
 * Where the leaf point `(x, y)` (local coordinates) appears in the book frame, with the leaf's
 * top edge at `top`. The hinge shader computes the inverse of this per pixel.
 */
export declare function projectHinge(x: number, y: number, size: SheetSize, top: number, cos: number, sin: number): Vec;
