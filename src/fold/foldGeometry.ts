// Vendored verbatim from coralynk-app src/presentation/components/journal/fold/foldGeometry.ts (commit 315d546).
// Keep in sync with the app; the 'worklet' directives are plain strings here.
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

/** Tolerance of the admissibility test, relative to the sheet size. */
const ADMISSIBLE_EPS = 1e-9;

/** The Grab_Point on the outer edge at the touch height, clamped into `[0, H]`. */
export function grabPoint(touchY: number, size: SheetSize): Vec {
  'worklet';
  return { x: size.width, y: Math.min(Math.max(touchY, 0), size.height) };
}

/** Where the Grab_Point lies when the sheet is fully turned over the Spine. */
export function turnedPoint(grab: Vec, size: SheetSize): Vec {
  'worklet';
  return { x: -size.width, y: grab.y };
}

/** Drive_Point of a Forward_Turn: the Grab_Point moved by the finger's translation. */
export function forwardDrivePoint(grab: Vec, translation: Vec): Vec {
  'worklet';
  return { x: grab.x + translation.x, y: grab.y + translation.y };
}

/**
 * Drive_Point of a Backward_Turn: the previous sheet starts fully turned and the finger moves
 * it back with a gain (D3), so the visible fold edge keeps up with the finger.
 */
export function backwardDrivePoint(grab: Vec, size: SheetSize, translation: Vec, gain: number): Vec {
  'worklet';
  return { x: -size.width + gain * translation.x, y: grab.y + gain * translation.y };
}

function dist(ax: number, ay: number, bx: number, by: number): number {
  'worklet';
  return Math.hypot(ax - bx, ay - by);
}

/**
 * True when both Spine corners stay on the fixed side of the Fold_Line of `grab` and `p`:
 * `|S - p| <= |S - grab|` for `S = (0, 0)` and `S = (0, H)`.
 */
export function isAdmissible(p: Vec, grab: Vec, size: SheetSize, eps?: number): boolean {
  'worklet';
  const tol = eps ?? ADMISSIBLE_EPS * (size.width + size.height);
  const r0 = dist(grab.x, grab.y, 0, 0);
  const rH = dist(grab.x, grab.y, 0, size.height);
  return dist(p.x, p.y, 0, 0) <= r0 + tol && dist(p.x, p.y, 0, size.height) <= rH + tol;
}

/**
 * The admissible point nearest to `p`. The Admissible_Region is the intersection of the disc
 * around `(0, 0)` with radius `|grab|` and the disc around `(0, H)` with radius
 * `|grab - (0, H)|`. The nearest point is `p` itself, its projection onto one circle when
 * that lies in the other disc, or one of the two circle intersections, which are exactly the
 * flat position `(W, gy)` and the fully turned one `(-W, gy)`.
 */
export function clampDrivePoint(p: Vec, grab: Vec, size: SheetSize): Vec {
  'worklet';
  if (size.width <= 0 || size.height <= 0) return p;
  if (isAdmissible(p, grab, size)) return p;
  const H = size.height;
  const r0 = dist(grab.x, grab.y, 0, 0);
  const rH = dist(grab.x, grab.y, 0, H);
  const d0 = dist(p.x, p.y, 0, 0);
  const dH = dist(p.x, p.y, 0, H);
  if (d0 > r0) {
    const q = { x: (p.x * r0) / d0, y: (p.y * r0) / d0 };
    if (isAdmissible(q, grab, size)) return q;
  }
  if (dH > rH) {
    const q = { x: (p.x * rH) / dH, y: H + ((p.y - H) * rH) / dH };
    if (isAdmissible(q, grab, size)) return q;
  }
  // The circles meet at y = gy, x = ±sqrt(r0² - gy²) = ±W.
  const cx = Math.sqrt(Math.max(r0 * r0 - grab.y * grab.y, 0));
  const right = { x: cx, y: grab.y };
  const left = { x: -cx, y: grab.y };
  return dist(p.x, p.y, right.x, right.y) <= dist(p.x, p.y, left.x, left.y) ? right : left;
}

/** The Fold_Line of `grab` and `p`, or `null` when they are too close to fold. */
export function foldLine(grab: Vec, p: Vec, epsilon: number): FoldLine | null {
  'worklet';
  const dx = grab.x - p.x;
  const dy = grab.y - p.y;
  const d = Math.hypot(dx, dy);
  if (d < epsilon) return null;
  return {
    point: { x: (grab.x + p.x) / 2, y: (grab.y + p.y) / 2 },
    normal: { x: dx / d, y: dy / d },
  };
}

/** Signed distance of `q` from the line, positive on the Grab_Point's side. */
export function signedDistance(q: Vec, line: FoldLine): number {
  'worklet';
  return (q.x - line.point.x) * line.normal.x + (q.y - line.point.y) * line.normal.y;
}

/** `q` reflected across the line. */
export function reflect(q: Vec, line: FoldLine): Vec {
  'worklet';
  const s = signedDistance(q, line);
  return { x: q.x - 2 * s * line.normal.x, y: q.y - 2 * s * line.normal.y };
}

/**
 * Distance from the line to the nearer Spine corner, measured toward the fixed side.
 * Negative when a corner lies on the folded side.
 */
export function spineClearance(line: FoldLine, size: SheetSize): number {
  'worklet';
  const top = -signedDistance({ x: 0, y: 0 }, line);
  const bottom = -signedDistance({ x: 0, y: size.height }, line);
  return Math.min(top, bottom);
}

/**
 * Curl_Radius: at most `maxRadius`, small enough that the Grab_Point lies past the cylinder
 * (`r <= d / 2π`), and small enough that the shifted curl axis does not reach the Spine
 * (`πr / 2 <= clearance`).
 */
export function curlRadius(grab: Vec, p: Vec, line: FoldLine, size: SheetSize, maxRadius: number): number {
  'worklet';
  const d = Math.hypot(grab.x - p.x, grab.y - p.y);
  const clearance = spineClearance(line, size);
  return Math.max(0, Math.min(maxRadius, d / (2 * Math.PI), (2 * clearance) / Math.PI));
}

/** The fold of `grab` held at `p`, or `null` when the sheet lies flat. */
export function foldOf(grab: Vec, p: Vec, size: SheetSize, maxRadius: number, epsilon: number): Fold | null {
  'worklet';
  const line = foldLine(grab, p, epsilon);
  if (line === null) return null;
  const radius = curlRadius(grab, p, line, size, maxRadius);
  const shift = (Math.PI * radius) / 2;
  return {
    line,
    radius,
    axis: { x: line.point.x - shift * line.normal.x, y: line.point.y - shift * line.normal.y },
  };
}

/**
 * Where the sheet point `x` appears on screen (in sheet coordinates) under `fold`, and which
 * side of the paper faces the viewer there. The shader computes the inverse of this map per
 * pixel; this forward map is what the property tests check.
 */
export function projectSheetPoint(x: Vec, fold: Fold): { screen: Vec; side: 'front' | 'back' } {
  'worklet';
  const n = fold.line.normal;
  const r = fold.radius;
  const u = (x.x - fold.axis.x) * n.x + (x.y - fold.axis.y) * n.y;
  let h: number;
  let side: 'front' | 'back';
  if (u <= 0) {
    h = u;
    side = 'front';
  } else if (u < Math.PI * r) {
    h = r * Math.sin(u / r);
    side = u < (Math.PI * r) / 2 ? 'front' : 'back';
  } else {
    h = Math.PI * r - u;
    side = 'back';
  }
  return { screen: { x: x.x + (h - u) * n.x, y: x.y + (h - u) * n.y }, side };
}

/** Turn_Progress: 0 when the sheet lies flat, 1 when it is fully turned. */
export function turnProgress(p: Vec, size: SheetSize): number {
  'worklet';
  if (size.width <= 0) return 0;
  return Math.min(Math.max((size.width - p.x) / (2 * size.width), 0), 1);
}
