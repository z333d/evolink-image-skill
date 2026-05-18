const TERMINAL = new Set(['completed', 'failed']);

export async function pollUntilDone({
  getTask,
  cancelTask,
  taskId,
  timeoutMs,
  intervalMs,
  onProgress,
  now = Date.now,
  sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
}) {
  const start = now();
  let last;

  while (true) {
    const task = await getTask(taskId);
    last = task;
    if (onProgress) onProgress(task);

    if (task.status === 'completed') return task;
    if (task.status === 'failed') {
      const err = new Error(task.error?.message ?? 'task failed');
      err.stage = 'polling';
      err.code = task.error?.code ?? 'task_failed';
      err.taskId = taskId;
      throw err;
    }

    if (now() - start >= timeoutMs) {
      if (cancelTask && last?.task_info?.can_cancel) {
        try { await cancelTask(taskId); } catch { /* ignore cancel errors */ }
      }
      const err = new Error(`task did not complete within ${timeoutMs}ms`);
      err.stage = 'polling';
      err.code = 'timeout';
      err.taskId = taskId;
      throw err;
    }

    await sleep(intervalMs);
  }
  // unreachable
  // eslint-disable-next-line no-unreachable
  void TERMINAL;
}
