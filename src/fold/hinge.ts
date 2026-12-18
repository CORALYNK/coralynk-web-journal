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
export const HINGE_PERSPECTIVE = 0.15;

/** The cover's angle about the spine: `cos` 1 lying on the right, -1 lying on the left. */
export function hingeAngle(drive: Vec, size: SheetSize): { cos: number; sin: number } {
  const cos = size.width > 0 ? Math.min(Math.max(drive.x / size.width, -1), 1) : 1;
  return { cos, sin: Math.sqrt(Math.max(0, 1 - cos * cos)) };
}

/**
 * The Drive_Point of a cover turn at eased progress `e` in `[0, 1]` (0 lying on the right).
 * Linear in angle, so the board starts and ends a turn as smoothly as it moves in the middle.
 */
export function hingeDrivePoint(e: number, grab: Vec, size: SheetSize): Vec {
  const c = Math.min(Math.max(e, 0), 1);
  return { x: size.width * Math.cos(Math.PI * c), y: grab.y };
}

/**
 * Where the leaf point `(x, y)` (local coordinates) appears in the book frame, with the leaf's
 * top edge at `top`. The hinge shader computes the inverse of this per pixel.
 */
export function projectHinge(x: number, y: number, size: SheetSize, top: number, cos: number, sin: number): Vec {
  const scale = 1 / (1 - (x * sin * HINGE_PERSPECTIVE) / size.width);
  const cy = top + size.height / 2;
  return { x: x * cos * scale, y: cy + (top + y - cy) * scale };
}
