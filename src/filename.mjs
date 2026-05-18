const MAX_TRIES = 1000;

export function resolveFilename(dir, base, ext, exists) {
  const normDir = dir.endsWith('/') ? dir.slice(0, -1) : dir;
  for (let i = 1; i <= MAX_TRIES; i++) {
    const suffix = i === 1 ? '' : `-${i}`;
    const path = `${normDir}/${base}${suffix}${ext}`;
    if (!exists(path)) return path;
  }
  throw new Error(`could not resolve filename collision for ${base}${ext} after ${MAX_TRIES} tries`);
}
