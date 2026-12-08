// jsonl-log — zero-dependency structured JSONL logger for Node.js.
// Only Node built-in modules are used.

import { appendFileSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

export const LEVELS = ['debug', 'info', 'warn', 'error'];
const LEVEL_RANK = Object.fromEntries(LEVELS.map((name, i) => [name, i]));

const FILE_RE = /^(\d{4})-(\d{2})-(\d{2})\.jsonl$/;

function todayName(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}.jsonl`;
}

function isValidLevel(level) {
  return typeof level === 'string' && level in LEVEL_RANK;
}

/** Delete *.jsonl files older than `maxFiles` days (keeps today + maxFiles - 1 past days). */
export function pruneOldFiles(dir, maxFiles) {
  if (!existsSync(dir) || !Number.isFinite(maxFiles) || maxFiles < 1) return [];
  const cutoff = new Date();
  cutoff.setHours(0, 0, 0, 0);
  cutoff.setDate(cutoff.getDate() - (maxFiles - 1));
  const removed = [];
  for (const name of readdirSync(dir)) {
    const m = FILE_RE.exec(name);
    if (!m) continue;
    const fileDate = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    if (fileDate < cutoff) {
      rmSync(join(dir, name), { force: true });
      removed.push(name);
    }
  }
  return removed;
}

/**
 * Create a logger.
 *
 * @param {object} [options]
 * @param {string} [options.dir='./logs']   Directory that holds the .jsonl files.
 * @param {string} [options.level='info']  Minimum level: 'debug' | 'info' | 'warn' | 'error'.
 * @param {number} [options.maxFiles=7]    How many days of log files to keep.
 * @param {boolean} [options.console=false] Also print each record to the console.
 * @param {boolean} [options.file=true]    Write records to daily .jsonl files.
 * @returns {{debug,info,warn,error,log,level,setLevel,close}}
 */
export function createLogger(options = {}) {
  const {
    dir = './logs',
    level = 'info',
    maxFiles = 7,
    console: toConsole = false,
    file = true,
  } = options;

  if (!isValidLevel(level)) {
    throw new TypeError(`jsonl-log: invalid level "${level}", expected one of ${LEVELS.join(', ')}`);
  }
  if (file) {
    mkdirSync(dir, { recursive: true });
    pruneOldFiles(dir, maxFiles);
  }

  let minRank = LEVEL_RANK[level];

  function write(levelName, msg, fields) {
    if (LEVEL_RANK[levelName] < minRank) return false;
    const record = { ts: new Date().toISOString(), level: levelName, msg, ...(fields ?? {}) };
    const line = JSON.stringify(record);
    if (file) {
      appendFileSync(join(dir, todayName()), line + '\n', 'utf8');
    }
    if (toConsole) {
      const extra = fields && Object.keys(fields).length > 0 ? ` ${JSON.stringify(fields)}` : '';
      const out = `[${record.ts}] ${levelName.toUpperCase()} ${msg}${extra}`;
      if (levelName === 'error') console.error(out);
      else if (levelName === 'warn') console.warn(out);
      else console.log(out);
    }
    return true;
  }

  const logger = {
    get level() {
      return LEVELS[minRank];
    },
    setLevel(next) {
      if (!isValidLevel(next)) {
        throw new TypeError(`jsonl-log: invalid level "${next}", expected one of ${LEVELS.join(', ')}`);
      }
      minRank = LEVEL_RANK[next];
    },
    log(levelName, msg, fields) {
      if (!isValidLevel(levelName)) {
        throw new TypeError(`jsonl-log: invalid level "${levelName}", expected one of ${LEVELS.join(', ')}`);
      }
      return write(levelName, msg, fields);
    },
    debug: (msg, fields) => write('debug', msg, fields),
    info: (msg, fields) => write('info', msg, fields),
    warn: (msg, fields) => write('warn', msg, fields),
    error: (msg, fields) => write('error', msg, fields),
    /** No-op: writes are synchronous, nothing is buffered. Kept so the logger can be swapped for an async one. */
    close() {},
  };
  return logger;
}

export default createLogger;
