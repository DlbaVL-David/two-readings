import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtempSync, cpSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { plan, allowed, searchName, route } from './plan.mjs';
import { validate, review } from './verify.mjs';
import { input, summaryOf, items, pickOf } from './compare.mjs';
import { read, base, collect, lock } from './inspect.mjs';

const pack = resolve(base, '..');
const index = JSON.parse(readFileSync(join(pack, 'evidence/index.json'), 'utf8'));
const paired = () => JSON.parse(read('comparison/paired.json'));
const lookup = (id, file = '') => JSON.parse(read('routed/' + id + file + '.json'));
const fixture = (id = '19') => [
  items.find((row) => row[0] === id),
  lookup(id),
  lookup(id, '-proof'),
  lookup(id, '-bundle'),
  index.entries,
  index.pin,
  true,
];
const changed = (fn) => {
  const f = fixture();
  fn(...f);
  assert.throws(() => validate(...f));
};
function sandbox(t) {
  const path = mkdtempSync(join(base, '.audit-'));
  t.after(() => rmSync(path, { recursive: true, force: true, maxRetries: 5 }));
  return path;
}
test('reconstruct both agent conditions and paired scores without inference', () => {
  lock();
  const r = collect(base, pack, null, index);
  assert.equal(r.receipts, 23);
  assert.deepEqual([r.first.size, r.first.receipts, r.first.supportedCorrect], [16, 6, 0]);
  assert.equal(r.rows.filter((row) => row.agent?.stopped).length, 13);
  assert.equal(r.routed.falseProposals, 1);
  assert.equal(r.routed.proposalsOnOpen, 0);
  assert.equal(r.rows.filter((row) => !row.tool).length, 15);
  assert.deepEqual(r.scores.routed, { correct: 15, wrong: 1, missed: 8, held: 8 });
  assert.deepEqual(r.scores.proposal, { correct: 2, wrong: 0, missed: 22, held: 8 });
  for (const score of Object.values(r.scores))
    assert.equal(
      Object.values(score).reduce((a, b) => a + b, 0),
      32,
    );
});
test('receipt can verify the wrong reading, extra punctuation never gets repaired', () => {
  const a = validate(...fixture());
  assert.equal(a.documented, true);
  assert.equal(a.answer, 'Grain Buds');
  assert.equal(a.expected, 'Xiaoman');
  assert.equal(a.candidateCorrect, false);
  const b = validate(...fixture('21'));
  assert.equal(b.retrievalCorrect, true);
  assert.equal(b.status, 'unsupported');
  assert.equal(b.candidateCorrect, null);
});
test('only an exact allowlisted query is eligible', () => {
  const row = plan.items[0];
  assert.equal(allowed(row, searchName, { query: 'calendar' }), true);
  assert.equal(allowed(row, 'other', { query: 'calendar' }), false);
  for (const args of [
    null,
    {},
    [],
    { query: 'safelight' },
    { query: 'calendar', note: 1 },
    { query: 'calendar', limit: 0 },
    { query: 'calendar', limit: null },
    { query: 'calendar', imageIds: ['wrong'] },
  ]) {
    assert.equal(allowed(row, searchName, args), false);
  }
});
test('reject altered prompt, answer source, allowed scope or receipt metadata', () => {
  changed((r, a) => (a.task.text += ' '));
  changed((r, a) => (a.hit.excerpt = a.hit.excerpt.replace('每逢', '每年')));
  changed((r, a) => (a.requests[0].args.query = 'shopkeeper'));
  changed((r, a) => (a.requests[0].args.limit = 1));
  changed((r, a) => (a.requests[0].args.unknown = true));
  changed((r, a) => (a.requests[0].allowed = false));
  changed((r, a) => a.requests.push({ ...a.requests[0] }));
  changed((r, a, p) => (p.verified.byteSha256 = '0'.repeat(64)));
  changed((r, a, p, b) => (b.receipt.authorization.principal = 'other'));
  changed((r, a, p, b) => b.receipt.returned[0].end--);
  changed((r, a, p, b) => (b.receipt.receiptId = lookup('21').hit.receiptId));
});
test('a guessed correct string cannot establish grounding', () => {
  const f = fixture();
  f[1].answer = 'Xiaoman';
  const result = validate(...f);
  assert.equal(result.exact, true);
  assert.equal(result.documented, false);
  assert.equal(result.supportedCorrect, false);
});
test('the prompt and routing rule do not see the reference answer', () => {
  for (const row of items) {
    const alt = [...row];
    alt[3] = 'irrelevant';
    assert.deepEqual(input(row, index.entries, false), input(alt, index.entries, false));
    assert.equal(route(row, index.entries), route(alt, index.entries));
    assert.deepEqual(
      input(row, index.entries, false).pair.reverse(),
      input(row, index.entries, true).pair,
    );
  }
});
test('paired runs require all rows, both orders, usage, model and reconstructed request', () => {
  for (const mutate of [
    (r) => r.rows.pop(),
    (r) => r.rows.reverse(),
    (r) => delete r.settings.revision,
    (r) => r.rows[0].calls.reverse(),
    (r) => (r.rows[0].calls[0].requestSha256 = 'a'.repeat(64)),
    (r) => r.rows[0].calls[0].receipts.reverse(),
    (r) => delete r.rows[0].calls[0].raw,
    (r) => delete r.rows[0].calls[0].finish,
    (r) => (r.rows[0].calls[0].usage.total_tokens = -1),
  ]) {
    const record = paired();
    mutate(record);
    assert.throws(() => summaryOf(record, index));
  }
});
test('invalid, truncated and abstaining answers remain distinguishable', () => {
  const { pair } = input(items[0], index.entries, false);
  assert.equal(pickOf({ raw: '{"pick":"A"}', finish: 'length' }, pair), 'invalid');
  for (const raw of ['', '{"pick":"A","extra":1}', '{}', '{"pick":"Z"}', 'not-json']) {
    assert.equal(pickOf({ raw, finish: 'stop' }, pair), 'invalid');
  }
  assert.equal(pickOf({ raw: '{"pick":"X"}', finish: 'stop' }, pair), null);
  const sample = summaryOf(paired(), index);
  for (const i of [16, 28]) {
    const r = sample.rows[i - 1];
    assert.equal(r.reference, null);
    assert.equal(r.agreed, 'crosswalk');
    assert.equal(r.proposal, null);
  }
});
test('tampered index cannot stand in for the pinned glossary', (t) => {
  const dir = sandbox(t);
  cpSync(join(pack, 'evidence'), join(dir, 'evidence'), { recursive: true });
  const file = join(dir, 'evidence/index.json');
  writeFileSync(file, readFileSync(file, 'utf8').replace('自己的', '回原处'));
  assert.throws(() => review(join(base, 'recorded'), dir, null));
});
test('archive rejects extra files, swapped output and missing rows', (t) => {
  const dir = sandbox(t);
  for (const name of ['recorded', 'routed', 'comparison'])
    cpSync(join(base, name), join(dir, name), { recursive: true });
  lock(dir);
  writeFileSync(join(dir, 'recorded', 'extra.json'), '{}');
  assert.throws(() => lock(dir));
  assert.throws(() => review(join(dir, 'recorded'), pack, null));
  rmSync(join(dir, 'recorded', 'extra.json'));
  writeFileSync(join(dir, 'routed', '01.json'), read('routed/02.json'));
  assert.throws(() => lock(dir));
  rmSync(join(dir, 'routed', '01.json'));
  assert.throws(() => lock(dir));
});
test('Knolo CLI accepts the recorded bundle and rejects an altered result', (t) => {
  const dir = sandbox(t);
  const file = join(dir, 'copy.json');
  const run = () =>
    spawnSync(
      process.execPath,
      [
        join(pack, 'node_modules/@knolo/cli/bin/knolo.mjs'),
        'receipt',
        'verify',
        file,
        '--pack',
        join(pack, 'evidence/skills.v5'),
      ],
      { encoding: 'utf8', timeout: 20000, windowsHide: true },
    );
  writeFileSync(file, read('routed/19-bundle.json'));
  const good = run();
  assert.equal(good.status, 0);
  assert.equal(JSON.parse(good.stdout).ok, true);
  const copy = lookup('19', '-bundle');
  copy.receipt.returned[0].end--;
  writeFileSync(file, JSON.stringify(copy));
  const bad = run();
  assert.ok(!bad.error);
  assert.notEqual(bad.status, 0);
});
