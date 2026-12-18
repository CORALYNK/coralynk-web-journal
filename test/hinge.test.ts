import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SAMPLE_BOOK } from '../src/book/content';

const LEAVES = SAMPLE_BOOK.leaves;
import { leafFrame } from '../src/book/model';
import { hingeAngle, projectHinge } from '../src/fold/hinge';
import { TurnController } from '../src/fold/turnController';

const n = LEAVES.length;
const cover = leafFrame(LEAVES[0]);
const W = cover.size.width;
const H = cover.size.height;

function controller(turned: number) {
  return new TurnController(
    {
      leafCount: n,
      leaf: (i) => {
        const f = leafFrame(LEAVES[i]);
        return { size: f.size, top: f.top, isCover: LEAVES[i].kind === 'cover' };
      },
    },
    turned,
  );
}

const close = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) <= eps * Math.max(1, Math.abs(b));

test('lying flat, the hinge projection leaves the board in place on the right', () => {
  const p = projectHinge(0.7 * W, 0.2 * H, cover.size, cover.top, 1, 0);
  assert.ok(close(p.x, 0.7 * W) && close(p.y, cover.top + 0.2 * H));
});

test('turned over, the board lies mirrored on the left at the same size', () => {
  const p = projectHinge(0.7 * W, 0.2 * H, cover.size, cover.top, -1, 0);
  assert.ok(close(p.x, -0.7 * W) && close(p.y, cover.top + 0.2 * H));
});

test('upright, the whole board projects onto the spine', () => {
  for (const x of [0, 0.5 * W, W]) assert.ok(close(projectHinge(x, 0, cover.size, cover.top, 0, 1).x, 0));
});

test('the angle follows the Drive_Point and is clamped', () => {
  assert.deepEqual(hingeAngle({ x: W, y: 0 }, cover.size), { cos: 1, sin: 0 });
  assert.ok(close(hingeAngle({ x: 0, y: 0 }, cover.size).sin, 1));
  assert.equal(hingeAngle({ x: -2 * W, y: 0 }, cover.size).cos, -1);
});

test('a cover click turn is rigid: the Drive_Point stays at the grab height and passes upright halfway', () => {
  const c = controller(0);
  c.turn(1);
  const ys = new Set<number>();
  let upright = false;
  for (let i = 0; i < 600 && c.step(1 / 120); i++) {
    const t = c.frame().turning;
    if (t === null) break;
    ys.add(Math.round(t.drive.y * 1000));
    if (Math.abs(t.drive.x) < 0.05 * W) upright = true;
  }
  assert.equal(ys.size, 1, 'the board does not move up or down');
  assert.ok(upright);
  assert.equal(c.turnedCount, 1);
});

test('closing the back cover turns it rigidly onto the left', () => {
  const c = controller(n - 1);
  c.turn(1);
  let last = W;
  for (let i = 0; i < 600 && c.step(1 / 120); i++) {
    const t = c.frame().turning;
    if (t === null) break;
    assert.ok(t.drive.x <= last + 1e-9, 'moves steadily toward the left');
    last = t.drive.x;
  }
  assert.equal(c.turnedCount, n);
});

test('hovering a cover tilts it only slightly', () => {
  const c = controller(0);
  c.hover({ x: W - 4, y: cover.top + H - 4 });
  for (let i = 0; i < 300 && c.step(1 / 60); i++);
  const t = c.frame().turning!;
  const { cos } = hingeAngle(t.drive, cover.size);
  assert.ok(cos < 1 && cos > Math.cos((15 * Math.PI) / 180), `tilt ${((Math.acos(cos) * 180) / Math.PI).toFixed(1)}°`);
});
