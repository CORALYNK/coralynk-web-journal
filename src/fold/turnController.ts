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
import { clampDrivePoint, grabPoint, turnProgress, type SheetSize, type Vec } from './foldGeometry';
import { hingeDrivePoint } from './hinge';
import { decideRelease, defaultTurnPath, type Direction } from './turnRelease';
import {
  COMMIT_FRACTION,
  COVER_PEEL_FACTOR,
  COVER_TURN_MS,
  FLING_VELOCITY,
  MAX_QUEUED_TURNS,
  PAGE_TURN_MS,
  PEEL_LIFT,
  PEEL_ZONE,
  QUEUED_TURN_MS,
  TURN_LIFT,
  TURN_SPRING,
} from './constants';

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

type Mode =
  /** Pointer down, the Drive_Point follows it. */
  | { kind: 'drag'; origin: Vec; startDrive: Vec }
  /** Released: springing to `target`, then `turned` becomes `turnedAfter`. */
  | { kind: 'spring'; target: Vec; velocity: Vec; turnedAfter: number }
  /** A click turn along the button path. */
  | { kind: 'path'; direction: Direction; elapsed: number; duration: number; startOffset: Vec }
  /** Hover peel; springs to `target`, and ends once back at rest with `ending`. */
  | { kind: 'peel'; side: 1 | -1; target: Vec; velocity: Vec; ending: boolean };

interface Active {
  leaf: number;
  grab: Vec;
  drive: Vec;
  mode: Mode;
}

export interface TurnControllerOptions {
  readonly leafCount: number;
  readonly leaf: (index: number) => TurnLeafInfo;
  /** Called when a turn settles and `turned` changes. */
  readonly onTurned?: (turned: number) => void;
  /** Turns are instant: no fold, no peel. */
  readonly reducedMotion?: boolean;
}

/** Spring sub-step, for stability at low frame rates. */
const SPRING_STEP = 1 / 240;
/** The spring is at rest when this close to its target (book units) and this slow (units/s). */
const REST_DISTANCE = 0.6;
const REST_SPEED = 8;

export class TurnController {
  private readonly options: TurnControllerOptions;
  private turned: number;
  private active: Active | null = null;
  private readonly queue: Direction[] = [];
  reducedMotion: boolean;

  constructor(options: TurnControllerOptions, turned = 0) {
    this.options = options;
    this.reducedMotion = options.reducedMotion ?? false;
    this.turned = clampInt(turned, 0, options.leafCount);
  }

  get turnedCount(): number {
    return this.turned;
  }

  get dragging(): boolean {
    return this.active?.mode.kind === 'drag';
  }

  frame(): TurnFrame {
    const a = this.active;
    if (a === null) return { turned: this.turned, turning: null, position: this.turned };
    const size = this.options.leaf(a.leaf).size;
    return {
      turned: this.turned,
      turning: { leaf: a.leaf, grab: a.grab, drive: a.drive },
      position: a.leaf + turnProgress(a.drive, size),
    };
  }

  /** Which leaf a press at book point `p` would turn, and which way, or `null`. */
  hitLeaf(p: Vec): { leaf: number; direction: Direction } | null {
    const side = p.x >= 0 ? 1 : -1;
    const leaf = side === 1 ? this.turned : this.turned - 1;
    if (leaf < 0 || leaf >= this.options.leafCount) return null;
    const info = this.options.leaf(leaf);
    const x = Math.abs(p.x);
    const y = p.y - info.top;
    if (x > info.size.width || y < 0 || y > info.size.height) return null;
    return { leaf, direction: side === 1 ? 1 : -1 };
  }

  /** Starts a drag at book point `p`. Returns false when there is nothing to grab there. */
  beginDrag(p: Vec): boolean {
    if (this.active !== null && this.active.mode.kind !== 'peel') return false;
    const hit = this.hitLeaf(p);
    if (hit === null) return false;
    if (this.reducedMotion) {
      this.active = null;
      return true;
    }
    const info = this.options.leaf(hit.leaf);
    const peel = this.active;
    if (peel !== null && peel.leaf === hit.leaf) {
      // Keep the lifted corner under the pointer.
      peel.mode = { kind: 'drag', origin: p, startDrive: peel.drive };
      return true;
    }
    const grab = grabPoint(p.y - info.top, info.size);
    const rest = hit.direction === 1 ? grab : { x: -info.size.width, y: grab.y };
    this.active = { leaf: hit.leaf, grab, drive: rest, mode: { kind: 'drag', origin: p, startDrive: rest } };
    return true;
  }

  /** Moves a drag to book point `p`. */
  drag(p: Vec): void {
    const a = this.active;
    if (a === null || a.mode.kind !== 'drag') return;
    const size = this.options.leaf(a.leaf).size;
    const wanted = {
      x: a.mode.startDrive.x + (p.x - a.mode.origin.x),
      y: a.mode.startDrive.y + (p.y - a.mode.origin.y),
    };
    a.drive = clampDrivePoint(wanted, a.grab, size);
  }

  /**
   * Ends a drag. `velocityX` is in CSS pixels per second. With `tap`, the press counts as a
   * click and plays a full turn on the side pressed.
   */
  release(velocityX: number, options: { tap?: boolean; cancelled?: boolean; direction?: Direction } = {}): void {
    const a = this.active;
    if (this.reducedMotion) {
      if (options.tap && options.direction !== undefined) this.turn(options.direction);
      return;
    }
    if (a === null || a.mode.kind !== 'drag') return;
    const info = this.options.leaf(a.leaf);
    const startedTurned = a.mode.startDrive.x < 0;
    const direction: Direction = startedTurned ? -1 : 1;
    if (options.tap && !options.cancelled) {
      this.active = null;
      this.startPath(direction, a.drive, this.durationFor(a.leaf));
      return;
    }
    const progress = turnProgress(a.drive, info.size);
    const outcome = options.cancelled
      ? 'fallBack'
      : decideRelease({
          direction,
          startProgress: startedTurned ? 1 : 0,
          progress,
          velocityX,
          canTurn: true,
          flingVelocity: FLING_VELOCITY,
          commitFraction: COMMIT_FRACTION,
        });
    const endTurned = (direction === 1) === (outcome === 'commit');
    const target = endTurned ? { x: -info.size.width, y: a.grab.y } : a.grab;
    a.mode = { kind: 'spring', target, velocity: { x: 0, y: 0 }, turnedAfter: endTurned ? a.leaf + 1 : a.leaf };
  }

  /** Plays a turn: `1` forward (toward the back cover), `-1` back. Queued while one plays. */
  turn(direction: Direction): boolean {
    const target = this.turned + this.queued() + direction;
    if (target < 0 || target > this.options.leafCount) return false;
    if (this.reducedMotion) {
      this.active = null;
      this.setTurned(this.turned + direction);
      return true;
    }
    const a = this.active;
    if (a !== null && a.mode.kind !== 'peel') {
      if (this.queue.length >= MAX_QUEUED_TURNS) return false;
      this.queue.push(direction);
      return true;
    }
    const leaf = direction === 1 ? this.turned : this.turned - 1;
    // Start from a lifted corner of the same leaf, so the turn continues the peel.
    const startDrive = a !== null && a.leaf === leaf ? a.drive : undefined;
    this.active = null;
    this.startPath(direction, startDrive, this.durationFor(leaf));
    return true;
  }

  /** Turns until `turned` equals `target`, quickly. Replaces queued turns. */
  goTo(target: number): void {
    const goal = clampInt(target, 0, this.options.leafCount);
    if (this.reducedMotion) {
      this.active = null;
      this.queue.length = 0;
      this.setTurned(goal);
      return;
    }
    this.queue.length = 0;
    const now = this.active !== null && this.active.mode.kind !== 'peel' ? this.settledTurned() : this.turned;
    const steps = goal - now;
    const direction: Direction = steps > 0 ? 1 : -1;
    for (let i = 0; i < Math.abs(steps); i++) this.queue.push(direction);
    if (this.active === null || this.active.mode.kind === 'peel') {
      const first = this.queue.shift();
      if (first !== undefined) {
        this.active = null;
        this.startPath(first, undefined, this.queue.length > 0 ? QUEUED_TURN_MS : this.durationFor(first === 1 ? this.turned : this.turned - 1));
      }
    }
  }

  /** Hover at book point `p` (or `null` when the pointer leaves): lifts a corner near it. */
  hover(p: Vec | null): void {
    if (this.reducedMotion) return;
    const a = this.active;
    if (a !== null && a.mode.kind !== 'peel') return;
    const peel = p === null ? null : this.peelAt(p);
    if (peel === null) {
      if (a !== null && a.mode.kind === 'peel') {
        a.mode.target = a.mode.side === 1 ? a.grab : { x: -this.options.leaf(a.leaf).size.width, y: a.grab.y };
        a.mode.ending = true;
      }
      return;
    }
    if (a !== null && a.mode.kind === 'peel' && a.leaf === peel.leaf) {
      a.mode.target = peel.target;
      a.mode.ending = false;
      return;
    }
    const size = this.options.leaf(peel.leaf).size;
    const grab = { x: size.width, y: size.height };
    const rest = peel.side === 1 ? grab : { x: -size.width, y: size.height };
    this.active = {
      leaf: peel.leaf,
      grab,
      drive: rest,
      mode: { kind: 'peel', side: peel.side, target: peel.target, velocity: { x: 0, y: 0 }, ending: false },
    };
  }

  /** Advances animations by `dt` seconds. Returns true while more frames are needed. */
  step(dt: number): boolean {
    const a = this.active;
    if (a === null) return false;
    const info = this.options.leaf(a.leaf);
    const mode = a.mode;
    if (mode.kind === 'drag') return false;
    if (mode.kind === 'path') {
      mode.elapsed += dt * 1000;
      const t = Math.min(mode.elapsed / mode.duration, 1);
      const p = this.pathPoint(t, a.grab, info, mode.direction);
      // A turn started from a lifted corner eases out of the lift instead of jumping.
      const k = (1 - t) * (1 - t);
      a.drive = clampDrivePoint({ x: p.x + mode.startOffset.x * k, y: p.y + mode.startOffset.y * k }, a.grab, info.size);
      if (t >= 1) this.finish(mode.direction === 1 ? a.leaf + 1 : a.leaf);
      return true;
    }
    let remaining = Math.min(dt, 0.1);
    while (remaining > 0) {
      const h = Math.min(SPRING_STEP, remaining);
      remaining -= h;
      const { mass, damping, stiffness } = TURN_SPRING;
      const ax = (-stiffness * (a.drive.x - mode.target.x) - damping * mode.velocity.x) / mass;
      const ay = (-stiffness * (a.drive.y - mode.target.y) - damping * mode.velocity.y) / mass;
      mode.velocity = { x: mode.velocity.x + ax * h, y: mode.velocity.y + ay * h };
      a.drive = clampDrivePoint(
        { x: a.drive.x + mode.velocity.x * h, y: a.drive.y + mode.velocity.y * h },
        a.grab,
        info.size,
      );
    }
    const distance = Math.hypot(a.drive.x - mode.target.x, a.drive.y - mode.target.y);
    const speed = Math.hypot(mode.velocity.x, mode.velocity.y);
    if (distance < REST_DISTANCE && speed < REST_SPEED) {
      a.drive = mode.target;
      if (mode.kind === 'spring') this.finish(mode.turnedAfter);
      else if (mode.ending) this.active = null;
      else return false;
    }
    return true;
  }

  private peelAt(p: Vec): { leaf: number; side: 1 | -1; target: Vec } | null {
    const hit = this.hitLeaf(p);
    if (hit === null) return null;
    const info = this.options.leaf(hit.leaf);
    const w = info.size.width;
    const h = info.size.height;
    // Distance from the outer bottom corner, in leaf coordinates.
    const dx = w - Math.abs(p.x);
    const dy = h - (p.y - info.top);
    const reach = PEEL_ZONE * w;
    const d = Math.hypot(dx, dy);
    if (d > reach) return null;
    const lift = PEEL_LIFT * w * (1 - d / reach) ** 0.5;
    const side = hit.direction === 1 ? 1 : -1;
    const grab = { x: w, y: h };
    const rest = side === 1 ? grab : { x: -w, y: h };
    // A page lifts its corner toward the inside, a little upward; a cover tilts open slightly.
    const target = info.isCover
      ? { x: rest.x - side * lift * COVER_PEEL_FACTOR, y: rest.y }
      : clampDrivePoint({ x: rest.x - side * lift, y: rest.y - 0.7 * lift }, grab, info.size);
    return { leaf: hit.leaf, side, target };
  }

  private startPath(direction: Direction, fromDrive: Vec | undefined, duration: number): void {
    const leaf = direction === 1 ? this.turned : this.turned - 1;
    const info = this.options.leaf(leaf);
    const grab = { x: info.size.width, y: info.size.height };
    const start = this.pathPoint(0, grab, info, direction);
    const offset = fromDrive ? { x: fromDrive.x - start.x, y: fromDrive.y - start.y } : { x: 0, y: 0 };
    this.active = {
      leaf,
      grab,
      drive: fromDrive ?? start,
      mode: { kind: 'path', direction, elapsed: 0, duration, startOffset: offset },
    };
  }

  /** The click path: the app's corner curl for pages, a turn linear in angle for covers. */
  private pathPoint(t: number, grab: Vec, info: TurnLeafInfo, direction: Direction): Vec {
    if (!info.isCover) return defaultTurnPath(t, info.size, direction, TURN_LIFT);
    // A board has weight: it eases in and out, where a page starts quickly.
    const c = Math.min(Math.max(t, 0), 1);
    const e = c * c * (3 - 2 * c);
    return hingeDrivePoint(direction === 1 ? e : 1 - e, grab, info.size);
  }

  private finish(turnedAfter: number): void {
    this.active = null;
    this.setTurned(turnedAfter);
    const next = this.queue.shift();
    if (next === undefined) return;
    const target = this.turned + next;
    if (target < 0 || target > this.options.leafCount) {
      this.queue.length = 0;
      return;
    }
    this.startPath(next, undefined, QUEUED_TURN_MS);
  }

  private setTurned(value: number): void {
    const next = clampInt(value, 0, this.options.leafCount);
    if (next === this.turned) return;
    this.turned = next;
    this.options.onTurned?.(next);
  }

  /** `turned` once the active turn settles in its current direction. */
  private settledTurned(): number {
    const a = this.active;
    if (a === null) return this.turned;
    const mode = a.mode;
    if (mode.kind === 'path') return mode.direction === 1 ? a.leaf + 1 : a.leaf;
    if (mode.kind === 'spring') return mode.turnedAfter;
    return this.turned;
  }

  private queued(): number {
    let sum = this.settledTurned() - this.turned;
    for (const d of this.queue) sum += d;
    return sum;
  }

  private durationFor(leaf: number): number {
    return leaf >= 0 && leaf < this.options.leafCount && this.options.leaf(leaf).isCover ? COVER_TURN_MS : PAGE_TURN_MS;
  }
}

function clampInt(v: number, lo: number, hi: number): number {
  return Math.min(Math.max(Math.round(v), lo), hi);
}
