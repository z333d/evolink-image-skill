const VALID_RESOLUTIONS = new Set(['1K', '2K', '4K']);
const VALID_QUALITIES = new Set(['low', 'medium', 'high']);
const MAX_REFS = 16;
const MAX_N = 10;

const LONG_TO_KEY = {
  '--prompt': 'prompt',
  '--size': 'size',
  '--resolution': 'resolution',
  '--quality': 'quality',
  '--n': 'n',
  '--out': 'out',
  '--timeout': 'timeout',
};

const SHORT_TO_KEY = {
  '-p': 'prompt',
  '-s': 'size',
  '-r': 'resolution',
  '-q': 'quality',
  '-n': 'n',
  '-o': 'out',
};

const BOOLEAN_FLAGS = new Set(['--quiet']);

export function parseArgs(argv) {
  const out = {
    prompt: null,
    readPromptFromStdin: false,
    size: 'auto',
    resolution: '2K',
    quality: 'medium',
    n: 1,
    refs: [],
    out: '.',
    timeout: 300,
    quiet: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const tok = argv[i];

    if (BOOLEAN_FLAGS.has(tok)) {
      out.quiet = true;
      continue;
    }

    if (tok === '--ref') {
      const v = argv[++i];
      if (v === undefined) throw new Error('--ref requires a value');
      validateRef(v);
      out.refs.push(v);
      continue;
    }

    const key = LONG_TO_KEY[tok] ?? SHORT_TO_KEY[tok];
    if (!key) throw new Error(`unknown flag: ${tok}`);
    const v = argv[++i];
    if (v === undefined) throw new Error(`${tok} requires a value`);

    if (key === 'prompt') {
      if (v === '-') {
        out.readPromptFromStdin = true;
        out.prompt = null;
      } else {
        out.prompt = v;
      }
    } else if (key === 'n') {
      const num = Number(v);
      if (!Number.isInteger(num) || num < 1 || num > MAX_N) {
        throw new Error(`n must be an integer 1-${MAX_N}`);
      }
      out.n = num;
    } else if (key === 'timeout') {
      const num = Number(v);
      if (!Number.isInteger(num) || num <= 0) {
        throw new Error('timeout must be a positive integer');
      }
      out.timeout = num;
    } else if (key === 'resolution') {
      if (!VALID_RESOLUTIONS.has(v)) {
        throw new Error(`resolution must be one of: ${[...VALID_RESOLUTIONS].join(', ')}`);
      }
      out.resolution = v;
    } else if (key === 'quality') {
      if (!VALID_QUALITIES.has(v)) {
        throw new Error(`quality must be one of: ${[...VALID_QUALITIES].join(', ')}`);
      }
      out.quality = v;
    } else {
      out[key] = v;
    }
  }

  if (out.refs.length > MAX_REFS) {
    throw new Error(`at most ${MAX_REFS} --ref allowed`);
  }
  if (!out.prompt && !out.readPromptFromStdin) {
    throw new Error('--prompt is required');
  }
  return out;
}

function validateRef(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`--ref must be a URL (got: ${value})`);
  }
  if (url.protocol !== 'https:') {
    throw new Error(`--ref must use https (got: ${url.protocol})`);
  }
}
