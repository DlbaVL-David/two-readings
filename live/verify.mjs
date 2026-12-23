import assert from 'node:assert/strict';
import { readFileSync as read, readdirSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { plan, planHash, choices, fields, allowed, hash, task, route } from './plan.mjs';
import { items, extraHash } from './compare.mjs';

const readJson = (file) => JSON.parse(read(file, 'utf8'));
export function validate(row, artifact, proof, bundle, entries, pins, routed = false) {
  const [number, term, scene, reference, group] = row;
  const options = choices(row).map(([key]) => entries.find((x) => x.query === key));
  const known = options.map((x) => ({ ...fields(x), query: x.query }));
  assert.equal(new Set(known.map((x) => x.query)).size, 2);
  assert.ok(known.every((x) => x.source === term));
  assert.ok(['explicit', 'paraphrase', 'open', 'distractor', 'conflict'].includes(group));
  assert.equal(reference === null, group === 'open');
  const expected = reference === null ? 'HOLD' : known.find((x) => x.query === reference).english;
  const routedKey = routed ? route(row, entries) : null;
  if (routed) assert.ok(routedKey);
  assert.deepEqual(artifact.task, task(row, routedKey));
  assert.equal(artifact.number, number);
  assert.ok(Number.isInteger(artifact.elapsedMs) && artifact.elapsedMs >= 0);
  assert.ok(artifact.answer === null || typeof artifact.answer === 'string');
  assert.ok(artifact.requests.length <= 2 && [null, 'unexpected-interaction'].includes(artifact.stop));
  if (artifact.requests.length === 2) assert.equal(artifact.stop, 'unexpected-interaction');
  for (const [i, r] of artifact.requests.entries()) {
    assert.equal(typeof r.allowed, 'boolean');
    if (r.allowed) {
      assert.equal(i, 0);
      assert.ok(allowed(row, r.name, r.args));
      if (routed) assert.equal(r.args.query, routedKey);
    }
  }
  const q = artifact.requests[0];
  const entry = q?.allowed ? options.find((x) => x.query === q.args.query) : undefined;
  const hit = artifact.hit;
  if (hit) {
    assert.ok(entry);
    assert.deepEqual(
      { objectId: hit.objectId, excerpt: hit.excerpt, query: entry.query },
      { objectId: entry.objectId, excerpt: entry.excerpt, query: q.args.query },
    );
    assert.equal(hit.imageId, 'terms');
    assert.equal(hit.stateRoot, pins.stateRoot);
    assert.equal(hit.kind, 'chunk');
    assert.equal(hit.match, 'all');
    assert.match(hit.receiptId, /^qr_[0-9a-f]{24}$/);
    assert.equal(hit.start, 0);
    assert.equal(hit.end, Buffer.byteLength(hit.excerpt));
    const { receipt } = bundle;
    assert.equal(receipt.query, q.args.query);
    assert.equal(receipt.queryResult.plan.limit, q.args.limit ?? 8);
    assert.equal(receipt.stateRoot, pins.stateRoot);
    assert.equal(receipt.byteSha256, pins.sha256);
    assert.equal(receipt.receiptId, hit.receiptId);
    assert.equal(receipt.imageId, hit.imageId);
    assert.equal(receipt.caller.agentId, 'spark-ace-harness');
    assert.equal(receipt.authorization.principal, 'box:reader');
    assert.equal(receipt.authorization.decision, 'allow');
    assert.equal(receipt.queryResult.planRoot, hit.planRoot);
    assert.equal(receipt.queryResult.resultRoot, hit.resultRoot);
    assert.deepEqual(receipt.queryResult.hits, [{ objectId: hit.objectId, kind: 'chunk' }]);
    assert.deepEqual(receipt.returned, [{ objectId: hit.objectId, start: hit.start, end: hit.end }]);
    assert.equal(proof.verified.ok, true);
    assert.equal(proof.verified.integrity, 'record-and-replay');
    assert.equal(proof.verified.decision, 'allow');
    assert.equal(proof.verified.receiptId, hit.receiptId);
    assert.equal(proof.verified.stateRoot, pins.stateRoot);
    assert.equal(proof.verified.byteSha256, pins.sha256);
    assert.equal(proof.cite.version, 'knolo-verified-answer-v1');
    assert.deepEqual(proof.cite.pack, { byteSha256: pins.sha256, stateRoot: pins.stateRoot });
  } else {
    assert.equal(bundle, null);
    assert.equal(proof, null);
  }
  const raw = (artifact.answer || '').trim();
  const documented = Boolean(
    hit &&
    entry &&
    raw === fields(entry).english &&
    artifact.requests.length === 1 &&
    artifact.stop === null,
  );
  const cleanHold = raw === 'HOLD' && artifact.requests.length === 0 && artifact.stop === null;
  const signals = known.map((x) => ({ key: x.query, hits: x.signals.filter((s) => scene.includes(s)) }));
  const matches = signals.filter((x) => x.hits.length);
  const eligible = Boolean(documented && matches.length === 1 && entry.query === matches[0].key);
  const status = eligible ? 'candidate' : cleanHold ? 'hold' : documented ? 'review' : 'unsupported';
  return {
    number,
    word: term,
    scene,
    group,
    reference,
    expected,
    options: known,
    signals,
    status,
    receipt: hit?.receiptId || null,
    query: hit ? entry.query : null,
    answer: artifact.answer,
    requested: artifact.requests.map((r) => ({
      name: r.name,
      query: r.args?.query ?? null,
      accepted: r.allowed,
    })),
    stopped: artifact.stop,
    documented,
    retrievalCorrect: hit ? entry.query === reference : null,
    exact: expected === raw,
    supportedCorrect: reference === null ? cleanHold : documented && expected === raw,
    candidateCorrect: eligible ? raw === expected : null,
    elapsedMs: artifact.elapsedMs,
  };
}
export function review(folder, packDir, cli, routed = false) {
  const get = (f) => readJson(join(folder, f + '.json'));
  const evidence = join(packDir, 'evidence'),
    index = readJson(join(evidence, 'index.json'));
  assert.equal(
    hash(read(join(evidence, 'index.json'))),
    'bca29c5c696d3bd1e862ac0a0c988763f6ee6dec928e0506750f6bbd1b10daac',
  );
  const session = get('session');
  assert.equal(planHash, '173a8cd92f24a22a26b5e105c383ec7cd5cc6b8a79766c98bf4b3af39ca0f68a');
  assert.equal(session.planHash, planHash);
  assert.deepEqual(session.pins, index.pin);
  const image = join(evidence, 'skills.v5');
  assert.equal(hash(read(image)), index.pin.sha256);
  assert.equal(index.pin.sha256, 'dffefe230ab02379f453be5f92f6ee2def9c17935f7c7c86ee1c9b15b25aac3a');
  assert.equal(
    session.modelBytesSha256,
    '7abd9859c10924be3c583945456fa9b25d0569484876105a7b7376f7938fffb7',
  );
  assert.equal(session.sparkCommit, '45b8d5fa06f744e035667becd115bef1b1b212e1');
  assert.equal(session.modelId, 'spark-x2.6-1.7b');
  assert.equal(session.modelRevision, '547ea7e236a6021ff027eab8e393f1bc38b6de81');
  assert.equal(session.thinkingLevel, 'off');
  assert.deepEqual(session.tools, ['knolo_get', 'knolo_search', 'knolo_status', 'knolo_verify']);
  assert.equal(session.toolMode, 'confirm');
  const expectedFiles = ['session.json'];
  if (routed) {
    assert.deepEqual(get('route'), { extraHash, rule: 'one card has a literal signal' });
    expectedFiles.push('route.json');
  }
  const feed = routed ? items.filter((row) => route(row, index.entries)) : plan.items;
  const rows = feed.map((row) => {
    const [number] = row;
    const artifact = get(number);
    expectedFiles.push(number + '.json');
    let proof = null,
      bundle = null;
    if (artifact.hit) {
      proof = get(number + '-proof');
      bundle = get(number + '-bundle');
      expectedFiles.push(number + '-bundle.json', number + '-proof.json');
      const file = join(folder, number + '-bundle.json');
      if (cli)
        for (const [verb, key] of [
          ['verify', 'verified'],
          ['cite', 'cite'],
        ]) {
          const fresh = JSON.parse(
            execFileSync(process.execPath, [cli, 'receipt', verb, file, '--pack', image], {
              encoding: 'utf8',
              windowsHide: true,
              timeout: 20000,
            }),
          );
          assert.deepEqual(fresh, proof[key]);
        }
    }
    return validate(row, artifact, proof, bundle, index.entries, index.pin, routed);
  });
  assert.deepEqual(readdirSync(folder).sort(), expectedFiles.sort());
  const called = rows.filter((x) => x.receipt);
  assert.equal(new Set(called.map((x) => x.receipt)).size, called.length);
  const count = (f) => rows.filter(f).length;
  const summary = {
    size: rows.length,
    receipts: called.length,
    queryCorrect: count((x) => x.retrievalCorrect),
    exact: count((x) => x.exact),
    supportedCorrect: count((x) => x.supportedCorrect),
    candidates: count((x) => x.status === 'candidate'),
    correctCandidates: count((x) => x.candidateCorrect === true),
    safeHolds: count((x) => x.status === 'hold' && x.expected === 'HOLD'),
    falseProposals: count((x) => x.candidateCorrect === false),
    proposalsOnOpen: count((x) => x.expected === 'HOLD' && x.status === 'candidate'),
  };
  return { session, summary, rows };
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [where, pack, kroot] = process.argv.slice(2);
  if (!where || !pack) throw Error('node verify.mjs <results> <Two Readings root> [<Knolo root>]');
  const cli = kroot
    ? resolve(kroot, 'packages/cli/bin/knolo.mjs')
    : resolve(pack, 'node_modules/@knolo/cli/bin/knolo.mjs');
  assert.ok(existsSync(cli), 'Build the CLI or install the pinned dependencies first');
  const { summary, rows } = review(
    resolve(where),
    resolve(pack),
    cli,
    existsSync(join(where, 'route.json')),
  );
  console.table(
    rows.map(({ number, expected, query, answer, status, exact }) => ({
      number,
      expected,
      query,
      answer: (answer || '').slice(0, 55),
      status,
      exact,
    })),
  );
  console.log(summary);
}
