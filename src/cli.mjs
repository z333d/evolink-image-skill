import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from './args.mjs';
import { resolveFilename } from './filename.mjs';
import { pollUntilDone } from './poll.mjs';
import { createTask, getTask, cancelTask, downloadImage, extFromUrl } from './api.mjs';

const EXIT_OK = 0;
const EXIT_API_FAIL = 1;
const EXIT_USAGE = 2;
const EXIT_TIMEOUT = 124;

function emitJson(obj) {
  process.stdout.write(`${JSON.stringify(obj, null, 2)}\n`);
}

function emitErr(opts, msg) {
  if (!opts.quiet) process.stderr.write(`[evolink] ${msg}\n`);
}

async function readStdin() {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  return Buffer.concat(chunks).toString('utf8').trim();
}

function buildRequestBody(opts) {
  const body = {
    model: 'gpt-image-2',
    prompt: opts.prompt,
  };
  if (opts.size !== 'auto') body.size = opts.size;
  if (opts.resolution) body.resolution = opts.resolution;
  if (opts.quality) body.quality = opts.quality;
  if (opts.n !== 1) body.n = opts.n;
  if (opts.refs.length) body.image_urls = opts.refs;
  return body;
}

function shortTaskId(taskId) {
  const parts = taskId.split('-');
  return parts[parts.length - 1] ?? taskId.slice(-8);
}

export async function main(argv) {
  let opts;
  try {
    opts = parseArgs(argv);
  } catch (err) {
    emitJson({ ok: false, error: { stage: 'validation', code: 'bad_args', message: err.message } });
    return EXIT_USAGE;
  }

  const apiKey = process.env.EVOLINK_API_KEY;
  if (!apiKey) {
    emitJson({
      ok: false,
      error: {
        stage: 'validation',
        code: 'missing_api_key',
        message: 'EVOLINK_API_KEY environment variable is not set',
      },
    });
    return EXIT_USAGE;
  }

  if (opts.readPromptFromStdin) {
    opts.prompt = await readStdin();
    if (!opts.prompt) {
      emitJson({ ok: false, error: { stage: 'validation', code: 'empty_prompt', message: 'stdin was empty' } });
      return EXIT_USAGE;
    }
  }

  const outDir = path.resolve(opts.out);
  if (!existsSync(outDir)) mkdirSync(outDir, { recursive: true });

  const started = Date.now();
  let task;
  try {
    emitErr(opts, `creating task...`);
    task = await createTask({ apiKey, body: buildRequestBody(opts) });
    emitErr(opts, `task created: ${task.id}`);
  } catch (err) {
    emitJson({ ok: false, error: { stage: err.stage ?? 'create_task', code: err.code ?? 'unknown', message: err.message } });
    return EXIT_API_FAIL;
  }

  let done;
  try {
    done = await pollUntilDone({
      getTask: (id) => getTask({ apiKey, taskId: id }),
      cancelTask: (id) => cancelTask({ apiKey, taskId: id }),
      taskId: task.id,
      timeoutMs: opts.timeout * 1000,
      intervalMs: 3000,
      onProgress: (t) => emitErr(opts, `polling... ${t.progress ?? 0}% (${t.status})`),
    });
  } catch (err) {
    emitJson({ ok: false, error: { stage: err.stage ?? 'polling', code: err.code ?? 'unknown', message: err.message, task_id: err.taskId } });
    return err.code === 'timeout' ? EXIT_TIMEOUT : EXIT_API_FAIL;
  }

  const urls = done.results ?? [];
  if (!urls.length) {
    emitJson({ ok: false, error: { stage: 'polling', code: 'no_results', message: 'task completed with no results', task_id: task.id } });
    return EXIT_API_FAIL;
  }

  emitErr(opts, `completed, downloading ${urls.length} image(s)`);

  const downloads = await Promise.all(urls.map(async (url, idx) => {
    const ext = extFromUrl(url);
    const base = `evolink-${shortTaskId(task.id)}-${idx + 1}`;
    const destPath = resolveFilename(outDir, base, ext, existsSync);
    try {
      await downloadImage({ url, destPath });
      const { statSync } = await import('node:fs');
      const bytes = statSync(destPath).size;
      emitErr(opts, `saved: ${destPath}`);
      return { url, path: destPath, bytes };
    } catch (err) {
      return { url, path: null, error: err.message };
    }
  }));

  const failed = downloads.filter((d) => !d.path);
  if (failed.length === urls.length) {
    emitJson({
      ok: false,
      error: { stage: 'download', code: 'all_failed', message: 'all downloads failed', task_id: task.id },
      images: downloads,
    });
    return EXIT_API_FAIL;
  }

  emitJson({
    ok: true,
    task_id: task.id,
    model: done.model ?? 'gpt-image-2',
    images: downloads,
    elapsed_ms: Date.now() - started,
  });
  return EXIT_OK;
}
