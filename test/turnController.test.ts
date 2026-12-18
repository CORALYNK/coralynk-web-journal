import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SAMPLE_BOOK } from '../src/book/content';

const LEAVES = SAMPLE_BOOK.leaves;
import { leafFrame } from '../src/book/model';
import { turnProgress } from '../src/fold/foldGeometry';
import { TurnController } from '../src/fold/turnController';

const n = LEAVES.length;

function make(turned = 0, reducedMotion = false) {
  const settled: number[] = [];
  const c = new TurnController(
    {
      leafCount: n,
      leaf: (i) => {
        const f = leafFrame(LEAVES[i]);
        return { size: f.size, top: f.top, isCover: LEAVES[i].kind === 'cover' };
      },
      onTurned: (t) => settled.push(t),
      reducedMotion,
    },
    turned,
  );
  return { c, settled };
}

/** Steps until the controller is idle (or a safety limit). */
function run(c: TurnController, seconds = 10) {
  for (let t = 0; t < seconds; t += 1 / 60) if (!c.step(1 / 60)) return;
}

const page = leafFrame(LEAVES[1]);
const W = page.size.width;
const H = page.size.height;

test('a click turn opens the cover and settles one leaf further', () => {
  const { c, settled } = make(0);
  assert.equal(c.turn(1), true);
  run(c);
  assert.equal(c.turnedCount, 1);
  assert.deepEqual(settled, [1]);
  assert.equal(c.frame().turning, null);
});

test('no turn past either cover', () => {
  assert.equal(make(0).c.turn(-1), false);
  assert.equal(make(n).c.turn(1), false);
});

test('turns asked for during a turn are queued and all play', () => {
  const { c, settled } = make(1);
  c.turn(1);
  c.turn(1);
  c.turn(1);
  run(c);
  assert.equal(c.turnedCount, 4);
  assert.deepEqual(settled, [2, 3, 4]);
});

test('queued turns stop at the back cover', () => {
  const { c } = make(n - 1);
  c.turn(1);
  assert.equal(c.turn(1), false);
  run(c);
  assert.equal(c.turnedCount, n);
});

test('goTo closes on either cover through every leaf', () => {
  const { c, settled } = make(2);
  c.goTo(n);
  run(c, 20);
  assert.equal(c.turnedCount, n);
  assert.deepEqual(settled, [3, 4, 5, 6]);
  c.goTo(0);
  run(c, 20);
  assert.equal(c.turnedCount, 0);
});

test('a forward drag past the commit fraction turns the page', () => {
  const { c } = make(2);
  // Book point on the right page, a third of the way down.
  assert.equal(c.beginDrag({ x: 0.9 * W, y: H / 3 }), true);
  c.drag({ x: 0.9 * W - 0.8 * W, y: H / 3 });
  const f = c.frame();
  assert.equal(f.turning?.leaf, 2);
  assert.ok(turnProgress(f.turning!.drive, page.size) > 0.2);
  c.release(0);
  run(c);
  assert.equal(c.turnedCount, 3);
});

test('a short forward drag falls back', () => {
  const { c } = make(2);
  c.beginDrag({ x: 0.9 * W, y: H / 2 });
  c.drag({ x: 0.85 * W, y: H / 2 });
  c.release(0);
  run(c);
  assert.equal(c.turnedCount, 2);
});

test('a fling commits a short drag', () => {
  const { c } = make(2);
  c.beginDrag({ x: 0.9 * W, y: H / 2 });
  c.drag({ x: 0.85 * W, y: H / 2 });
  c.release(-1500);
  run(c);
  assert.equal(c.turnedCount, 3);
});

test('a backward drag from the left page brings the leaf back', () => {
  const { c } = make(3);
  assert.equal(c.beginDrag({ x: -0.9 * W, y: H / 2 }), true);
  assert.equal(c.frame().turning?.leaf, 2);
  c.drag({ x: 0.5 * W, y: H / 2 });
  c.release(0);
  run(c);
  assert.equal(c.turnedCount, 2);
});

test('the drive point never leaves the admissible region (the page stays attached)', () => {
  const { c } = make(2);
  c.beginDrag({ x: 0.9 * W, y: H / 2 });
  for (const p of [
    { x: -3 * W, y: -2 * H },
    { x: 5 * W, y: 3 * H },
    { x: 0, y: -H },
  ]) {
    c.drag(p);
    const d = c.frame().turning!.drive;
    const grab = c.frame().turning!.grab;
    const tol = 1e-6 * (W + H);
    assert.ok(Math.hypot(d.x, d.y) <= Math.hypot(grab.x, grab.y) + tol);
    assert.ok(Math.hypot(d.x, d.y - H) <= Math.hypot(grab.x, grab.y - H) + tol);
  }
});

test('presses outside the book or on an empty side grab nothing', () => {
  const { c } = make(0);
  assert.equal(c.beginDrag({ x: -0.5 * W, y: H / 2 }), false, 'left of a closed book');
  assert.equal(c.beginDrag({ x: 0.5 * W, y: 2 * H }), false, 'below the book');
  assert.equal(make(n).c.beginDrag({ x: 0.5 * W, y: H / 2 }), false, 'right of a book closed at the back');
});

test('a tap plays a full turn on the side pressed', () => {
  const { c } = make(3);
  c.beginDrag({ x: -0.5 * W, y: H / 2 });
  c.release(0, { tap: true, direction: -1 });
  run(c);
  assert.equal(c.turnedCount, 2);
});

test('hovering near the outer corner lifts it and leaving lets it fall back', () => {
  const { c } = make(2);
  c.hover({ x: W - 5, y: H - 5 });
  run(c);
  const lifted = c.frame().turning;
  assert.ok(lifted !== null);
  assert.ok(lifted.drive.x < W);
  c.hover(null);
  run(c);
  assert.equal(c.frame().turning, null);
  assert.equal(c.turnedCount, 2);
});

test('under reduced motion turns are instant and nothing folds', () => {
  const { c, settled } = make(1, true);
  c.turn(1);
  assert.equal(c.turnedCount, 2);
  assert.equal(c.step(1 / 60), false);
  c.hover({ x: W - 5, y: H - 5 });
  assert.equal(c.frame().turning, null);
  c.goTo(n);
  assert.equal(c.turnedCount, n);
  assert.deepEqual(settled, [2, n]);
});
