import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveFilename } from '../src/filename.mjs';

const never = () => false;

test('returns base path when nothing exists', () => {
  assert.equal(
    resolveFilename('/out', 'evolink-abc-1', '.png', never),
    '/out/evolink-abc-1.png',
  );
});

test('appends -2 when base exists', () => {
  const taken = new Set(['/out/evolink-abc-1.png']);
  const exists = (p) => taken.has(p);
  assert.equal(
    resolveFilename('/out', 'evolink-abc-1', '.png', exists),
    '/out/evolink-abc-1-2.png',
  );
});

test('appends -3 when base and -2 exist', () => {
  const taken = new Set([
    '/out/evolink-abc-1.png',
    '/out/evolink-abc-1-2.png',
  ]);
  const exists = (p) => taken.has(p);
  assert.equal(
    resolveFilename('/out', 'evolink-abc-1', '.png', exists),
    '/out/evolink-abc-1-3.png',
  );
});

test('handles nested unfilled slots', () => {
  const taken = new Set([
    '/out/x.png',
    '/out/x-3.png',
  ]);
  const exists = (p) => taken.has(p);
  assert.equal(
    resolveFilename('/out', 'x', '.png', exists),
    '/out/x-2.png',
  );
});

test('preserves extension with dot', () => {
  assert.equal(
    resolveFilename('/d', 'name', '.jpeg', never),
    '/d/name.jpeg',
  );
});

test('handles trailing slash in dir', () => {
  assert.equal(
    resolveFilename('/d/', 'name', '.png', never),
    '/d/name.png',
  );
});

test('gives up with a clear error if 1000 collisions', () => {
  const exists = () => true;
  assert.throws(() => resolveFilename('/d', 'x', '.png', exists), /collision/i);
});
