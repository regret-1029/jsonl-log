#!/usr/bin/env node
// jsonl-log CLI viewer.
// Usage: node cli.mjs <log-dir> [--level warn] [--grep keyword] [--tail N] [--json]

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { LEVELS } from './index.mjs';

const USAGE = `jsonl-log viewer

Usage:
  node cli.mjs <log-dir> [options]

Options:
  --level <level>   Only show records at or above this level (debug|info|warn|error)
  --grep <text>     Only show records whose JSON line contains this text
  --tail <N>        Only show the last N matching records
  --json            Print raw JSON lines instead of human-readable lines
  --help, -h        Show this help
`;

function parseArgs(argv) {
  const args = { dir: null, level: null, grep: null, tail: null, json: false, help: false };
  const rest = [...argv];
  while (rest.length > 0) {
    const a = rest.shift();
    if (a === '--help' || a === '-h') args.help = true;
    else if (a === '--json') args.json = true;
    else if (a === '--level') args.level = rest.shift();
    else if (a === '--grep') args.grep = rest.shift();
    else if (a === '--tail') args.tail = Number(rest.shift());
    else if (a.startsWith('--')) {
      console.error(`Unknown option: ${a}\n${USAGE}`);
      process.exit(2);
    } else if (args.dir === null) args.dir = a;
    else {
      console.error(`Unexpected argument: ${a}\n${USAGE}`);
      process.exit(2);
    }
  }
  return args;
}

function readRecords(dir) {
  const files = readdirSync(dir)
    .filter((name) => /^\d{4}-\d{2}-\d{2}\.jsonl$/.test(name))
    .sort();
  const records = [];
  for (const name of files) {
    const text = readFileSync(join(dir, name), 'utf8');
    for (const line of text.split('\n')) {
      if (!line.trim()) continue;
      try {
        records.push(JSON.parse(line));
      } catch {
        records.push({ ts: '', level: 'info', msg: line, _unparsed: true });
      }
    }
  }
  return records;
}

function formatRecord(r) {
  if (r._unparsed) return r.msg;
  const { ts, level, msg, ...fields } = r;
  const extra = Object.keys(fields).length > 0 ? ` ${JSON.stringify(fields)}` : '';
  return `[${ts}] ${String(level).toUpperCase()} ${msg}${extra}`;
}

export function main(argv = process.argv.slice(2)) {
  const args = parseArgs(argv);
  if (args.help || !args.dir) {
    console.log(USAGE);
    return args.help ? 0 : 2;
  }
  if (args.level !== null && !LEVELS.includes(args.level)) {
    console.error(`Invalid level "${args.level}", expected one of ${LEVELS.join(', ')}`);
    return 2;
  }
  if (args.tail !== null && (!Number.isInteger(args.tail) || args.tail < 0)) {
    console.error(`Invalid --tail value "${args.tail}", expected a non-negative integer`);
    return 2;
  }
  if (!existsSync(args.dir)) {
    console.error(`Log directory not found: ${args.dir}`);
    return 1;
  }

  const rank = Object.fromEntries(LEVELS.map((name, i) => [name, i]));
  let records = readRecords(args.dir);
  if (args.level !== null) {
    records = records.filter((r) => rank[r.level] >= rank[args.level]);
  }
  if (args.grep !== null) {
    records = records.filter((r) => JSON.stringify(r).includes(args.grep));
  }
  if (args.tail !== null) {
    records = records.slice(-args.tail);
  }
  for (const r of records) {
    console.log(args.json ? JSON.stringify(r) : formatRecord(r));
  }
  return 0;
}

process.exitCode = main();
