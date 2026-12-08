# jsonl-log

Zero-dependency structured JSONL logger for Node.js — daily file rotation, automatic retention cleanup, level filtering, and a CLI viewer. No packages to install, no build step: it only uses Node built-in modules.

## The problem it solves

Small Node projects usually end up with one of two bad options: `console.log` everywhere (unsearchable, unstructured, lost on restart) or a logging library that pulls in a dependency tree for a job a few lines of code can do. `jsonl-log` is the middle ground: one line of JSON per log record, one file per day, old files cleaned up automatically, and a tiny CLI to read the logs back.

## Install

No installation needed — copy `index.mjs` into your project, or clone this repo:

```bash
git clone https://github.com/regret-1029/jsonl-log.git
```

Requires Node ≥ 18. No dependencies, no build step.

## Usage

```js
import { createLogger } from './index.mjs';

const log = createLogger({
  dir: './logs',      // log directory (created if missing)
  level: 'info',      // minimum level: debug | info | warn | error
  maxFiles: 7,        // keep 7 days of log files, delete older ones on startup
  console: true,      // also print each record to the console
});

log.debug('cache miss', { key: 'user:42' });
log.info('user signed in', { userId: 'u_42' });
log.warn('slow query', { ms: 812 });
log.error('payment failed', { orderId: 'ord_101' });
```

Each record is one JSON line in the current day's file (`logs/2026-12-08.jsonl`):

```json
{"ts":"2026-12-08T01:55:00.000Z","level":"info","msg":"user signed in","userId":"u_42"}
```

## API

### `createLogger(options)`

| Option | Default | Description |
| --- | --- | --- |
| `dir` | `'./logs'` | Directory for the `.jsonl` files (created if missing). |
| `level` | `'info'` | Minimum level: `debug` < `info` < `warn` < `error`. |
| `maxFiles` | `7` | Days of log files to keep; older files are deleted on startup. |
| `console` | `false` | Also print each record to the console (readable format). |
| `file` | `true` | Write records to daily `.jsonl` files. Set `false` for console-only logging. |

Returns a logger with:

- `debug(msg, fields?)`, `info(msg, fields?)`, `warn(msg, fields?)`, `error(msg, fields?)` — write a record; `fields` is an optional object merged into the JSON line.
- `log(level, msg, fields?)` — write a record at an explicit level.
- `level` (getter) and `setLevel(level)` — read or change the minimum level at runtime.
- `close()` — no-op (writes are synchronous, nothing is buffered); included so the logger can be swapped for an async one later.

### `pruneOldFiles(dir, maxFiles)`

Deletes `YYYY-MM-DD.jsonl` files older than the retention window and returns the list of removed filenames. `createLogger` calls this automatically on startup.

## CLI viewer

```bash
node cli.mjs <log-dir> [--level warn] [--grep keyword] [--tail N] [--json]
```

```bash
node cli.mjs ./logs                  # show everything, newest last
node cli.mjs ./logs --level warn     # only warn and error
node cli.mjs ./logs --grep payment   # only lines containing "payment"
node cli.mjs ./logs --tail 20        # only the last 20 matching lines
node cli.mjs ./logs --level error --json   # raw JSON lines, for piping to jq
```

## Example

```bash
node example.mjs
node cli.mjs ./demo-logs --level warn
```

## Tests

```bash
npm test
```

8 tests, no test framework — just `node:test` and `node:assert`. They cover writing and daily file naming, level filtering (including runtime `setLevel`), retention pruning (including startup cleanup), and CLI filtering/search/tail.

## License

MIT — see [LICENSE](LICENSE).
