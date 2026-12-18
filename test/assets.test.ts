import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_VARIANT, JOURNAL_VARIANTS, parseVariant } from '../src/assets';
test('the variant attribute names a known model', () => {
  assert.deepEqual([...JOURNAL_VARIANTS], ['default', 'gray']);
  assert.equal(parseVariant('default'), 'default');
  assert.equal(parseVariant('gray'), 'gray');
});
test('missing and unknown variants name no model, so the element falls back to the default', () => {
  assert.equal(parseVariant(null), null);
  assert.equal(parseVariant(''), null);
  assert.equal(parseVariant('Gray'), null);
  assert.equal(parseVariant('grey'), null);
  assert.equal(DEFAULT_VARIANT, 'default');
});
