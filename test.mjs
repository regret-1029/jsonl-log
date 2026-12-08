// Tests for jsonl-log — run with `npm test` (node --test test.mjs).
// No test framework: only node:test / node:assert plus Node built-ins.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createLogger, pruneOldFiles } from './index.mjs';

const cliPath = join(fileURLToPath(new URL('.', import.meta.url)), 'cli.mjs');

function tmpDir() {
  return mkdtempSync(join(tmpdir(), 'jsonl-log-test-'));
}

function todayName() {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}.jsonl`;
}

function readRecords(dir) {
  return readFileSync(join(dir, todayName()), 'utf8')
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line));
}

function runCli(dir, args = []) {
  return execFileSync(process.execPath, [cliPath, dir, ...args], { encoding: 'utf8' });
}

test('writes one JSON line per record into today\'s file', () => {
  const dir = tmpDir();
  const log = createLogger({ dir });
  log.info('hello world', { userId: 'u_1' });
  log.error('something broke', { code: 500 });

  const file = join(dir, todayName());
  assert.ok(existsSync(file), `expected log file ${todayName()} to exist`);
  const records = readRecords(dir);
  assert.equal(records.length, 2);
  assert.equal(records[0].level, 'info');
  assert.equal(records[0].msg, 'hello world');
  assert.equal(records[0].userId, 'u_1');
  assert.equal(records[1].level, 'error');
  assert.equal(records[1].code, 500);
  for (const r of records) {
    assert.match(r.ts, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/, 'ts must be ISO 8601');
  }
});

test('level filtering drops records below the configured level', () => {
  const dir = tmpDir();
  const log = createLogger({ dir, level: 'warn' });
  log.debug('too quiet');
  log.info('still too quiet');
  log.warn('this one counts');
  log.error('and this one');

  const records = readRecords(dir);
  assert.deepEqual(records.map((r) => r.level), ['warn', 'error']);
});

test('setLevel changes filtering at runtime', () => {
  const dir = tmpDir();
  const log = createLogger({ dir, level: 'error' });
  log.info('dropped');
  log.setLevel('info');
  log.info('kept');
  assert.deepEqual(readRecords(dir).map((r) => r.msg), ['kept']);
});

test('invalid level throws', () => {
  assert.throws(() => createLogger({ dir: tmpDir(), level: 'nope' }), /invalid level/);
});

test('prunes files older than the retention window, keeps recent ones', () => {
  const dir = tmpDir();
  const daysAgo = (n) => {
    const d = new Date();
    d.setDate(d.getDate() - n);
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${d.getFullYear()}-${m}-${day}.jsonl`;
  };
  writeFileSync(join(dir, daysAgo(30)), '{"level":"info","msg":"old"}\n');
  writeFileSync(join(dir, daysAgo(10)), '{"level":"info","msg":"old-ish"}\n');
  writeFileSync(join(dir, daysAgo(2)), '{"level":"info","msg":"recent"}\n');
  writeFileSync(join(dir, 'notes.txt'), 'not a log file');

  const removed = pruneOldFiles(dir, 7);
  assert.deepEqual(removed.sort(), [daysAgo(10), daysAgo(30)].sort());
  assert.deepEqual(readdirSync(dir).sort(), [daysAgo(2), 'notes.txt'].sort());
});

test('startup cleanup removes stale files when a logger is created', () => {
  const dir = tmpDir();
  writeFileSync(join(dir, '2001-01-01.jsonl'), '{"level":"info","msg":"ancient"}\n');
  createLogger({ dir, maxFiles: 7 });
  assert.ok(!existsSync(join(dir, '2001-01-01.jsonl')));
});

test('CLI: --level filters, --grep searches, --tail limits', () => {
  const dir = tmpDir();
  const log = createLogger({ dir, level: 'debug' });
  log.debug('debug line');
  log.info('user logged in', { userId: 'u_9' });
  log.warn('disk almost full');
  log.error('payment failed for order 7');

  const all = runCli(dir);
  assert.match(all, /debug line/);
  assert.match(all, /payment failed/);

  const warnPlus = runCli(dir, ['--level', 'warn']);
  assert.doesNotMatch(warnPlus, /debug line/);
  assert.doesNotMatch(warnPlus, /user logged in/);
  assert.match(warnPlus, /disk almost full/);
  assert.match(warnPlus, /payment failed/);

  const grepped = runCli(dir, ['--grep', 'payment']);
  assert.doesNotMatch(grepped, /disk almost full/);
  assert.match(grepped, /payment failed for order 7/);

  const tailed = runCli(dir, ['--tail', '2']);
  assert.doesNotMatch(tailed, /debug line/);
  assert.doesNotMatch(tailed, /user logged in/);
  assert.match(tailed, /disk almost full/);
  assert.match(tailed, /payment failed/);

  const json = runCli(dir, ['--level', 'error', '--json']);
  const parsed = JSON.parse(json.trim());
  assert.equal(parsed.level, 'error');
  assert.equal(parsed.msg, 'payment failed for order 7');
});

test('CLI: missing directory exits non-zero', () => {
  assert.throws(() => runCli(join(tmpDir(), 'does-not-exist')), /not found/);
});
