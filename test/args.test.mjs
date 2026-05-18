import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseArgs } from '../src/args.mjs';

test('parses prompt with --prompt', () => {
  const r = parseArgs(['--prompt', 'a cat']);
  assert.equal(r.prompt, 'a cat');
});

test('parses prompt with short -p', () => {
  const r = parseArgs(['-p', 'a cat']);
  assert.equal(r.prompt, 'a cat');
});

test('applies defaults', () => {
  const r = parseArgs(['-p', 'x']);
  assert.equal(r.size, 'auto');
  assert.equal(r.resolution, '2K');
  assert.equal(r.quality, 'medium');
  assert.equal(r.n, 1);
  assert.deepEqual(r.refs, []);
  assert.equal(r.out, '.');
  assert.equal(r.timeout, 300);
  assert.equal(r.quiet, false);
});

test('parses all long flags', () => {
  const r = parseArgs([
    '--prompt', 'x',
    '--size', '16:9',
    '--resolution', '4K',
    '--quality', 'high',
    '--n', '3',
    '--out', './out',
    '--timeout', '120',
    '--quiet',
  ]);
  assert.equal(r.size, '16:9');
  assert.equal(r.resolution, '4K');
  assert.equal(r.quality, 'high');
  assert.equal(r.n, 3);
  assert.equal(r.out, './out');
  assert.equal(r.timeout, 120);
  assert.equal(r.quiet, true);
});

test('parses short flags', () => {
  const r = parseArgs(['-p', 'x', '-s', '1:1', '-r', '1K', '-q', 'low', '-n', '2', '-o', './o']);
  assert.equal(r.size, '1:1');
  assert.equal(r.resolution, '1K');
  assert.equal(r.quality, 'low');
  assert.equal(r.n, 2);
  assert.equal(r.out, './o');
});

test('collects multiple --ref into refs array', () => {
  const r = parseArgs([
    '-p', 'x',
    '--ref', 'https://a.com/1.png',
    '--ref', 'https://b.com/2.png',
  ]);
  assert.deepEqual(r.refs, ['https://a.com/1.png', 'https://b.com/2.png']);
});

test('throws when prompt is missing', () => {
  assert.throws(() => parseArgs([]), /prompt/i);
});

test('throws when --prompt has no value', () => {
  assert.throws(() => parseArgs(['--prompt']), /prompt/i);
});

test('throws when n is out of range', () => {
  assert.throws(() => parseArgs(['-p', 'x', '-n', '0']), /n must be/i);
  assert.throws(() => parseArgs(['-p', 'x', '-n', '11']), /n must be/i);
});

test('throws when n is not an integer', () => {
  assert.throws(() => parseArgs(['-p', 'x', '-n', 'abc']), /n must be/i);
});

test('throws when more than 16 refs', () => {
  const refs = Array.from({ length: 17 }, (_, i) => ['--ref', `https://x.com/${i}.png`]).flat();
  assert.throws(() => parseArgs(['-p', 'x', ...refs]), /16/);
});

test('throws when ref is not a URL', () => {
  assert.throws(() => parseArgs(['-p', 'x', '--ref', './local.png']), /url/i);
  assert.throws(() => parseArgs(['-p', 'x', '--ref', '/abs/path.png']), /url/i);
});

test('throws on http:// ref (must be https)', () => {
  assert.throws(() => parseArgs(['-p', 'x', '--ref', 'http://insecure.com/1.png']), /https/i);
});

test('throws on unknown flag', () => {
  assert.throws(() => parseArgs(['-p', 'x', '--bogus']), /unknown/i);
});

test('throws on invalid resolution', () => {
  assert.throws(() => parseArgs(['-p', 'x', '-r', '8K']), /resolution/i);
});

test('throws on invalid quality', () => {
  assert.throws(() => parseArgs(['-p', 'x', '-q', 'ultra']), /quality/i);
});

test('throws on negative timeout', () => {
  assert.throws(() => parseArgs(['-p', 'x', '--timeout', '-5']), /timeout/i);
});

test('returns readFromStdin flag when prompt is "-"', () => {
  const r = parseArgs(['-p', '-']);
  assert.equal(r.prompt, null);
  assert.equal(r.readPromptFromStdin, true);
});
