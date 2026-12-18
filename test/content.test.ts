import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bookFromPages, facesUsing, imageSources, isBackFace, SAMPLE_BOOK } from '../src/book/content';
import { SHEET } from '../src/book/geometry';
import { authoredBox, fitRect } from '../src/book/painter';

test('pages go two per leaf between the covers, odd pages on the right', () => {
  const book = bookFromPages([{ src: 'a.png' }, { src: 'b.png' }, { src: 'c.png' }, {}]);
  assert.deepEqual(
    book.leaves.map((l) => [l.front, l.back]),
    [
      ['cover-front', 'endpaper-front'],
      ['page-1', 'page-2'],
      ['page-3', 'page-4'],
      ['endpaper-back', 'cover-back'],
    ],
  );
  assert.equal(book.pageCount, 4);
  assert.ok(isBackFace(book, 'page-2') && !isBackFace(book, 'page-3'));
});

test('an odd page count gets a blank last left-hand page', () => {
  const book = bookFromPages([{ src: 'a.png' }, { src: 'b.png' }, { src: 'c.png' }]);
  assert.equal(book.leaves.length, 4);
  assert.equal(book.pageCount, 3);
  assert.deepEqual(book.faces.get('page-4'), { kind: 'authored', paper: 'dotted', image: null });
});

test('no pages gives a book of covers and endpapers only', () => {
  const book = bookFromPages([]);
  assert.deepEqual(book.leaves.map((l) => l.kind), ['cover', 'cover']);
});

test('page options default to a contained, multiplied image in the writing area on dotted paper', () => {
  const face = bookFromPages([{ src: 'a.png' }]).faces.get('page-1');
  assert.deepEqual(face, {
    kind: 'authored',
    paper: 'dotted',
    alt: undefined,
    image: { src: 'a.png', area: 'writing', fit: 'contain', blend: 'multiply' },
  });
  const blank = bookFromPages([{ src: '' }]).faces.get('page-1');
  assert.equal(blank?.kind === 'authored' && blank.image, null);
});

test('image sources are listed once and mapped back to their pages', () => {
  const book = bookFromPages([{ src: 'a.png' }, { src: 'b.png' }, { src: 'a.png' }]);
  assert.deepEqual(imageSources(book), ['a.png', 'b.png']);
  assert.deepEqual(facesUsing(book, 'a.png'), ['page-1', 'page-3']);
});

test('the sample book keeps its eight pages', () => {
  assert.equal(SAMPLE_BOOK.pageCount, 8);
  assert.equal(SAMPLE_BOOK.leaves.length, 6);
});

test('the writing area keeps its wider margin on the spine side of each page', () => {
  const right = authoredBox('writing', false);
  const left = authoredBox('writing', true);
  assert.ok(right.x > SHEET.width - right.x - right.width, 'right-hand page: wider on the left');
  assert.ok(Math.abs(left.x - (SHEET.width - right.x - right.width)) < 1e-9, 'left-hand page mirrors it');
  assert.deepEqual(authoredBox('sheet', true), { x: 0, y: 0, width: SHEET.width, height: SHEET.height });
});

test('contain fits inside the box, cover fills it, fill stretches', () => {
  const box = { x: 10, y: 20, width: 100, height: 200 };
  const wide = { width: 400, height: 100 };
  assert.deepEqual(fitRect(wide, box, 'contain'), { x: 10, y: 107.5, width: 100, height: 25 });
  const cover = fitRect(wide, box, 'cover');
  assert.equal(cover.height, 200);
  assert.equal(cover.width, 800);
  assert.equal(cover.x, 10 + (100 - 800) / 2);
  assert.deepEqual(fitRect(wide, box, 'fill'), box);
});

test('the spoken description lists page numbers and alt texts without doubled periods', async () => {
  // describeSpread lives in the element module, which needs DOM globals only when instantiated.
  (globalThis as { HTMLElement?: unknown }).HTMLElement ??= class {};
  const { describeSpread } = await import('../src/JournalElement');
  const book = bookFromPages([{ src: 'a.png', alt: 'Una nube' }, { src: 'b.png', alt: 'Hoy respiré.' }, { alt: '¿Y mañana?' }]);
  assert.equal(describeSpread(book, 0), 'Journal cerrado: portada. Usa las flechas para abrirlo.');
  assert.equal(describeSpread(book, 1), 'Página 1 de 3. Una nube.');
  assert.equal(describeSpread(book, 2), 'Páginas 2 y 3 de 3. Hoy respiré. ¿Y mañana?');
  assert.equal(describeSpread(book, 3), 'Final del journal.');
  assert.equal(describeSpread(book, 4), 'Journal cerrado: contraportada.');
});
