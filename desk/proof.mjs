import { readFileSync, writeFileSync, statSync } from 'node:fs';
import { replay } from '../replay.mjs';
import { terminology, exportLedger, checkLedger } from './model.mjs';

// Use original archive IDs in a portable handoff. replay() also rebuilds and
// makes new MCP calls, comparing their stable identities against the archive.
const [op, path, dest, unexpected] = process.argv.slice(2);
if (!path || unexpected || !(op === 'review' && dest || op === 'check' && !dest)) {
  console.error('node desk/proof.mjs review input.txt draft.json  |  node desk/proof.mjs check draft.json');
  process.exitCode = 2;
} else {
  try {
    const info = statSync(path);
    if (!info.isFile() || info.size > (op === 'review' ? 48_003 : 4_000_000)) throw Error('Check input file size');
    const text = new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(path));
    const raw = op === 'check' ? JSON.parse(text) : null;
    const pack = terminology(await replay());
    const ledger = op === 'check' ? checkLedger(pack, raw) : exportLedger(pack, text);
    if (op === 'review') writeFileSync(dest, JSON.stringify(ledger, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
    const suggestions = ledger.rows.filter(r => r.suggestion !== null).length;
    const selected = ledger.rows.filter(r => r.receiptId !== null).length;
    console.log('PASS verified pack, rebuilt image and replayed', pack.entries.length, 'queries.');
    console.log(ledger.rows.length, 'occurrences,', suggestions, 'suggestions,', selected, 'editorial choices.');
    console.log('The receipts cover card retrieval only. A reviewer must judge each reading.');
  } catch (error) {
    console.error('Review failed.', error.message.split('\n')[0]);
    process.exitCode = 1;
  }
}

