/**
 * Pure geometry of the page fold (issue #76, `journal-page-fold` design, "Pure geometry").
 *
 * Everything is in sheet coordinates: origin at the sheet's top-left corner, `x` to the
 * right, `y` down, width `W`, height `H`. The Spine is the left edge, from `(0, 0)` to
 * `(0, H)`. The Turning_Sheet is held at its Grab_Point `G = (W, gy)` on the outer edge, and
 * `P` (the Drive_Point) is where that point is now.
 *
 * - The Fold_Line is the perpendicular bisector of `G` and `P`, so folding `G` across it
 *   lands on `P`.
 * - `P` is clamped into the intersection of two discs around the Spine corners, where both
 *   corners stay on the fixed side of the Fold_Line (the page never detaches). The clamp does
 *   not keep the folded part on the sheet: it may bend past the top and bottom edges (D10).
 * - The folded part wraps around a cylinder of radius `r` near the fold. The curl axis is
 *   shifted `πr / 2` toward the fixed side, so `G` still lands on `P` (D2).
 *
 * Every function is a worklet so gesture and animation callbacks can call it on the UI
 * thread. Under Jest the directive is a plain string and has no effect.
 */
export interface Vec {
    readonly x: number;
    readonly y: number;
}
export interface SheetSize {
    readonly width: number;
    readonly height: number;
}
/** A line through `point`, with `normal` a unit vector pointing toward the Grab_Point's side. */
export interface FoldLine {
    readonly point: Vec;
    readonly normal: Vec;
}
export interface Fold {
    readonly line: FoldLine;
    /** Curl_Radius. 0 gives a flat fold. */
    readonly radius: number;
    /** A point on the curl axis, which is parallel to the Fold_Line. */
    readonly axis: Vec;
}
/** The Grab_Point on the outer edge at the touch height, clamped into `[0, H]`. */
export declare function grabPoint(touchY: number, size: SheetSize): Vec;
/** Where the Grab_Point lies when the sheet is fully turned over the Spine. */
export declare function turnedPoint(grab: Vec, size: SheetSize): Vec;
/** Drive_Point of a Forward_Turn: the Grab_Point moved by the finger's translation. */
export declare function forwardDrivePoint(grab: Vec, translation: Vec): Vec;
/**
 * Drive_Point of a Backward_Turn: the previous sheet starts fully turned and the finger moves
 * it back with a gain (D3), so the visible fold edge keeps up with the finger.
 */
export declare function backwardDrivePoint(grab: Vec, size: SheetSize, translation: Vec, gain: number): Vec;
/**
 * True when both Spine corners stay on the fixed side of the Fold_Line of `grab` and `p`:
 * `|S - p| <= |S - grab|` for `S = (0, 0)` and `S = (0, H)`.
 */
export declare function isAdmissible(p: Vec, grab: Vec, size: SheetSize, eps?: number): boolean;
/**
 * The admissible point nearest to `p`. The Admissible_Region is the intersection of the disc
 * around `(0, 0)` with radius `|grab|` and the disc around `(0, H)` with radius
 * `|grab - (0, H)|`. The nearest point is `p` itself, its projection onto one circle when
 * that lies in the other disc, or one of the two circle intersections, which are exactly the
 * flat position `(W, gy)` and the fully turned one `(-W, gy)`.
 */
export declare function clampDrivePoint(p: Vec, grab: Vec, size: SheetSize): Vec;
/** The Fold_Line of `grab` and `p`, or `null` when they are too close to fold. */
export declare function foldLine(grab: Vec, p: Vec, epsilon: number): FoldLine | null;
/** Signed distance of `q` from the line, positive on the Grab_Point's side. */
export declare function signedDistance(q: Vec, line: FoldLine): number;
/** `q` reflected across the line. */
export declare function reflect(q: Vec, line: FoldLine): Vec;
/**
 * Distance from the line to the nearer Spine corner, measured toward the fixed side.
 * Negative when a corner lies on the folded side.
 */
export declare function spineClearance(line: FoldLine, size: SheetSize): number;
/**
 * Curl_Radius: at most `maxRadius`, small enough that the Grab_Point lies past the cylinder
 * (`r <= d / 2π`), and small enough that the shifted curl axis does not reach the Spine
 * (`πr / 2 <= clearance`).
 */
export declare function curlRadius(grab: Vec, p: Vec, line: FoldLine, size: SheetSize, maxRadius: number): number;
/** The fold of `grab` held at `p`, or `null` when the sheet lies flat. */
export declare function foldOf(grab: Vec, p: Vec, size: SheetSize, maxRadius: number, epsilon: number): Fold | null;
/**
 * Where the sheet point `x` appears on screen (in sheet coordinates) under `fold`, and which
 * side of the paper faces the viewer there. The shader computes the inverse of this map per
 * pixel; this forward map is what the property tests check.
 */
export declare function projectSheetPoint(x: Vec, fold: Fold): {
    screen: Vec;
    side: 'front' | 'back';
};
/** Turn_Progress: 0 when the sheet lies flat, 1 when it is fully turned. */
export declare function turnProgress(p: Vec, size: SheetSize): number;
