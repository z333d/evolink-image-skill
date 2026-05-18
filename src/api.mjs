import { createWriteStream } from 'node:fs';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const BASE_URL = process.env.EVOLINK_BASE_URL ?? 'https://api.evolink.ai';

function authHeaders(apiKey) {
  return {
    'Authorization': `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
  };
}

function apiError(stage, status, body, taskId) {
  const errObj = body?.error ?? {};
  const err = new Error(errObj.message ?? `HTTP ${status}`);
  err.stage = stage;
  err.code = errObj.code ?? `http_${status}`;
  err.status = status;
  if (taskId) err.taskId = taskId;
  return err;
}

async function readBody(res) {
  const text = await res.text();
  if (!text) return null;
  try { return JSON.parse(text); } catch { return { raw: text }; }
}

export async function createTask({ apiKey, body, fetchFn = fetch }) {
  const res = await fetchFn(`${BASE_URL}/v1/images/generations`, {
    method: 'POST',
    headers: authHeaders(apiKey),
    body: JSON.stringify(body),
  });
  const parsed = await readBody(res);
  if (!res.ok) throw apiError('create_task', res.status, parsed);
  return parsed;
}

export async function getTask({ apiKey, taskId, fetchFn = fetch }) {
  const res = await fetchFn(`${BASE_URL}/v1/tasks/${encodeURIComponent(taskId)}`, {
    method: 'GET',
    headers: authHeaders(apiKey),
  });
  const parsed = await readBody(res);
  if (!res.ok) throw apiError('polling', res.status, parsed, taskId);
  return parsed;
}

export async function cancelTask({ apiKey, taskId, fetchFn = fetch }) {
  const res = await fetchFn(`${BASE_URL}/v1/tasks/${encodeURIComponent(taskId)}/cancel`, {
    method: 'POST',
    headers: authHeaders(apiKey),
  });
  if (!res.ok) {
    const parsed = await readBody(res);
    throw apiError('cancel', res.status, parsed, taskId);
  }
}

export async function downloadImage({ url, destPath, fetchFn = fetch }) {
  const res = await fetchFn(url);
  if (!res.ok || !res.body) {
    const err = new Error(`download failed: HTTP ${res.status}`);
    err.stage = 'download';
    err.code = `http_${res.status}`;
    throw err;
  }
  const fileStream = createWriteStream(destPath);
  await pipeline(Readable.fromWeb(res.body), fileStream);
}

export function extFromUrl(url) {
  try {
    const u = new URL(url);
    const m = u.pathname.match(/\.(png|jpg|jpeg|webp)$/i);
    return m ? `.${m[1].toLowerCase()}` : '.png';
  } catch {
    return '.png';
  }
}
