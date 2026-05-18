import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pollUntilDone } from '../src/poll.mjs';

function makeClock() {
  let now = 0;
  const timers = [];
  return {
    now: () => now,
    sleep: (ms) => new Promise((resolve) => {
      timers.push({ at: now + ms, resolve });
      timers.sort((a, b) => a.at - b.at);
    }),
    advance: async () => {
      const next = timers.shift();
      if (!next) return;
      now = next.at;
      next.resolve();
      await Promise.resolve();
    },
    flush: async () => {
      while (timers.length) {
        // eslint-disable-next-line no-await-in-loop
        const next = timers.shift();
        now = next.at;
        next.resolve();
        // eslint-disable-next-line no-await-in-loop
        await Promise.resolve();
      }
    },
  };
}

test('resolves immediately when task is completed on first poll', async () => {
  const getTask = async () => ({ id: 't1', status: 'completed', progress: 100, results: ['url1'] });
  const clock = makeClock();
  const p = pollUntilDone({ getTask, taskId: 't1', timeoutMs: 10_000, intervalMs: 100, now: clock.now, sleep: clock.sleep });
  const result = await p;
  assert.equal(result.status, 'completed');
  assert.deepEqual(result.results, ['url1']);
});

test('polls multiple times until completed', async () => {
  const statuses = ['pending', 'processing', 'processing', 'completed'];
  let i = 0;
  const getTask = async () => ({
    id: 't1', status: statuses[i++] ?? 'completed', progress: 25 * i, results: i >= 4 ? ['u'] : undefined,
  });
  const clock = makeClock();
  const p = pollUntilDone({ getTask, taskId: 't1', timeoutMs: 10_000, intervalMs: 100, now: clock.now, sleep: clock.sleep });
  // Drain sleeps as they get queued
  for (let k = 0; k < 10; k++) {
    await new Promise((r) => setImmediate(r));
    await clock.advance();
  }
  const result = await p;
  assert.equal(result.status, 'completed');
  assert.equal(i, 4);
});

test('rejects when task fails', async () => {
  const getTask = async () => ({
    id: 't1', status: 'failed', error: { code: 'content_policy', message: 'blocked', type: 'task_error' },
  });
  const clock = makeClock();
  await assert.rejects(
    pollUntilDone({ getTask, taskId: 't1', timeoutMs: 10_000, intervalMs: 100, now: clock.now, sleep: clock.sleep }),
    (err) => {
      assert.equal(err.stage, 'polling');
      assert.equal(err.code, 'content_policy');
      assert.match(err.message, /blocked/);
      return true;
    },
  );
});

test('rejects with timeout after timeoutMs elapses', async () => {
  const getTask = async () => ({ id: 't1', status: 'processing', progress: 10, task_info: { can_cancel: true } });
  const clock = makeClock();
  const cancelled = [];
  const cancelTask = async (id) => { cancelled.push(id); };
  const p = pollUntilDone({
    getTask, cancelTask, taskId: 't1', timeoutMs: 500, intervalMs: 100, now: clock.now, sleep: clock.sleep,
  });
  const rejection = assert.rejects(p, (err) => {
    assert.equal(err.stage, 'polling');
    assert.equal(err.code, 'timeout');
    return true;
  });
  for (let k = 0; k < 20; k++) {
    await new Promise((r) => setImmediate(r));
    await clock.advance();
  }
  await rejection;
  assert.deepEqual(cancelled, ['t1']);
});

test('calls onProgress with progress percent', async () => {
  const statuses = [
    { status: 'pending', progress: 0 },
    { status: 'processing', progress: 50 },
    { status: 'completed', progress: 100, results: ['u'] },
  ];
  let i = 0;
  const getTask = async () => ({ id: 't1', ...statuses[i++] });
  const progress = [];
  const clock = makeClock();
  const p = pollUntilDone({
    getTask, taskId: 't1', timeoutMs: 10_000, intervalMs: 100,
    onProgress: (s) => progress.push({ status: s.status, progress: s.progress }),
    now: clock.now, sleep: clock.sleep,
  });
  for (let k = 0; k < 6; k++) {
    await new Promise((r) => setImmediate(r));
    await clock.advance();
  }
  await p;
  assert.deepEqual(progress, [
    { status: 'pending', progress: 0 },
    { status: 'processing', progress: 50 },
    { status: 'completed', progress: 100 },
  ]);
});

test('does not cancel on timeout when task_info.can_cancel is false', async () => {
  const getTask = async () => ({ id: 't1', status: 'processing', progress: 10, task_info: { can_cancel: false } });
  const clock = makeClock();
  const cancelled = [];
  const cancelTask = async (id) => { cancelled.push(id); };
  const p = pollUntilDone({
    getTask, cancelTask, taskId: 't1', timeoutMs: 200, intervalMs: 100, now: clock.now, sleep: clock.sleep,
  });
  const rejection = assert.rejects(p, (err) => err.code === 'timeout');
  for (let k = 0; k < 10; k++) {
    await new Promise((r) => setImmediate(r));
    await clock.advance();
  }
  await rejection;
  assert.deepEqual(cancelled, []);
});
