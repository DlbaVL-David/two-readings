import assert from 'node:assert/strict';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, resolve, dirname } from 'node:path';
import { checkCards, score, summaryOf } from './compare.mjs';
import { review } from './verify.mjs';
import { hash } from './plan.mjs';

export const base = dirname(fileURLToPath(import.meta.url));
export const read = (path) => readFileSync(join(base, path), 'utf8');
export function inventory(dir = base) {
  const out = {};
  for (const folder of ['recorded', 'comparison', 'routed']) {
    for (const p of readdirSync(join(dir, folder), { withFileTypes: true }).sort((a, b) =>
      a.name < b.name ? -1 : a.name > b.name ? 1 : 0,
    )) {
      const file = folder + '/' + p.name;
      assert.ok(p.isFile() && /^[a-z0-9-]+\.json$/.test(p.name));
      out[file] = hash(readFileSync(join(dir, file)));
    }
  }
  return out;
}
export function lock(dir = base) {
  assert.equal(
    hash(read('files.json')),
    '1c761c3bfe3baac11f4ed65b662506e2c6afabfbbb5c9648800c17c47caca2ae',
  );
  const recorded = JSON.parse(read('files.json'));
  assert.deepEqual(inventory(dir), recorded, 'Data file set or bytes changed');
}
export function collect(dir, pack, cli, index) {
  const first = review(join(dir, 'recorded'), pack, cli);
  const routed = review(join(dir, 'routed'), pack, cli, true);
  const paired = summaryOf(JSON.parse(readFileSync(join(dir, 'comparison/paired.json'), 'utf8')), index);
  const receipts = [...first.rows, ...routed.rows].filter((x) => x.receipt).map((x) => x.receipt);
  assert.equal(new Set(receipts).size, receipts.length);
  const rows = paired.rows.map((r) => {
    const agent = first.rows.find((x) => x.number === r.number) || null;
    const tool = routed.rows.find((x) => x.number === r.number) || null;
    assert.equal(Boolean(tool), Boolean(r.literal));
    if (tool?.query) assert.equal(tool.query, r.literal);
    const routedKey = tool?.status === 'candidate' ? tool.query : null;
    return { ...r, agent, tool, routedKey };
  });
  const scores = { ...paired.scores, routed: score(rows, 'routedKey') };
  return {
    rows,
    scores,
    first: first.summary,
    routed: routed.summary,
    receipts: receipts.length,
    pin: index.pin,
  };
}
export async function audit(pack, cli) {
  lock();
  const index = await checkCards(pack);
  const cliFile = cli || join(pack, 'node_modules/@knolo/cli/bin/knolo.mjs');
  return collect(base, pack, cliFile, index);
}
export function makePage(report) {
  const json = JSON.stringify(report)
    .replaceAll('<', '\\u003c')
    .replaceAll('\u2028', '\\u2028')
    .replaceAll('\u2029', '\\u2029');
  return read('page.html')
    .replace('/*style*/', () => read('report.css'))
    .replace('/*report*/', () => json)
    .replace('/*app*/', () => read('report.js'));
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const pack = resolve(args[0] || join(base, '..'));
  const report = await audit(pack);
  console.log(report.receipts, 'agent search receipts checked against the pack');
  console.table(report.scores);
  const html = makePage(report);
  if (args[1]) {
    writeFileSync(resolve(args[1]), html, { flag: 'wx' });
    console.log('Wrote new report');
  } else {
    assert.equal(hash(read('FieldTest.html')), hash(html), 'Report differs from the archive');
    console.log('Report matches the archive');
  }
}
