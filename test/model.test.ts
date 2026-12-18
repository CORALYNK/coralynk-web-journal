import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SAMPLE_BOOK } from '../src/book/content';

const LEAVES = SAMPLE_BOOK.leaves;
import { BODY_LEFT, BODY_RIGHT, COVER } from '../src/book/geometry';
import { bookState, centringShift, sceneLayers } from '../src/book/model';

const n = LEAVES.length;
const textures = (turned: number, turning: number | null) => sceneLayers(LEAVES, turned, turning).flat.map((l) => l.texture);

test('closed on the front cover: the cover on the right, nothing on the left', () => {
  assert.deepEqual(textures(0, null), ['book-body', 'cover-front']);
  const { flat, restingRects } = sceneLayers(LEAVES, 0, null);
  assert.equal(flat[0].rect, BODY_RIGHT);
  assert.equal(restingRects.length, 1);
});

test('closed on the back cover: the back cover on the left, nothing on the right', () => {
  assert.deepEqual(textures(n, null), ['book-body', 'cover-back']);
  assert.equal(sceneLayers(LEAVES, n, null).flat[0].rect, BODY_LEFT);
});

test('first spread: front endpaper on the left with no stack under it, first page on the right', () => {
  assert.deepEqual(textures(1, null), ['book-body', 'endpaper-front', 'page-1']);
});

test('a middle spread shows both bodies first, then both faces', () => {
  assert.deepEqual(textures(2, null), ['book-body', 'book-body', 'page-2', 'page-3']);
});

test('last spread: last page on the left, back endpaper on the right without a stack', () => {
  assert.deepEqual(textures(n - 1, null), ['book-body', 'page-8', 'endpaper-back']);
});

test('a turning leaf is left out of both sides, and the faces around it are shown', () => {
  // Forward turn of leaf 2 from spread 2.
  assert.deepEqual(textures(2, 2), ['book-body', 'book-body', 'page-2', 'page-5']);
  // Backward turn of leaf 1 from spread 2: the endpaper is revealed on the left.
  assert.deepEqual(textures(2, 1), ['book-body', 'book-body', 'endpaper-front', 'page-3']);
});

test('opening the front cover reveals the first page, with nothing under the cover on the left', () => {
  assert.deepEqual(textures(0, 0), ['book-body', 'page-1']);
});

test('the stack edges stay under the last page while it turns', () => {
  assert.deepEqual(textures(n - 2, n - 2), ['book-body', 'book-body', 'page-6', 'endpaper-back']);
});

test('book states', () => {
  assert.equal(bookState(0, n), 'closed-front');
  assert.equal(bookState(3, n), 'open');
  assert.equal(bookState(n, n), 'closed-back');
});

test('the book is centred while closed and the shift follows the cover turns', () => {
  assert.equal(centringShift(0, n), -COVER.width / 2);
  assert.equal(centringShift(1, n), 0);
  assert.equal(centringShift(3, n), 0);
  assert.equal(centringShift(n, n), COVER.width / 2);
  const half = centringShift(0.5, n);
  assert.ok(half > -COVER.width / 2 && half < 0);
});
