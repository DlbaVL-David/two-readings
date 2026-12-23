import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { plan, planHash, task, allowed, hash, searchName, route } from './plan.mjs';
import { checkCards, extraHash, items } from './compare.mjs';
const [output, cutnote, knolo, pack, flag] = process.argv.slice(2);
const routing = flag === '--route';
const index = routing ? await checkCards(resolve(pack, '..')) : null;
const { fromSpark, openLocal, id, commit, revision, pinned } = await import(
  pathToFileURL(join(cutnote, 'local.mjs'))
);
const { prepare } = await import(
  pathToFileURL(join(knolo, 'examples/spark-ace-harness-mcp/prepare.mjs'))
);
const cli = join(knolo, 'packages/cli/bin/knolo.mjs');
const { McpServers } = await fromSpark('packages/core/src/mcp/servers.js');
const { AgentKernel } = await fromSpark('packages/core/src/harness/kernel.js');
const json = async (p) => JSON.parse(await readFile(p, 'utf8'));
const store = async (name, d) =>
  writeFile(join(output, name + '.json'), JSON.stringify(d, null, 2) + '\n', { flag: 'wx' });
const pins = await json(join(pack, 'pin.json'));
assert.equal(pins.sha256, 'dffefe230ab02379f453be5f92f6ee2def9c17935f7c7c86ee1c9b15b25aac3a');
const imagePath = join(pack, 'skills.v5');
assert.equal(hash(await readFile(imagePath)), pins.sha256);
const cliRun = (...args) =>
  JSON.parse(
    execFileSync(process.execPath, [cli, ...args], {
      encoding: 'utf8',
      windowsHide: true,
      timeout: 23000,
    }),
  );
const dir = resolve('mcp');
const { entry, auditDir, mount } = await prepare(dir, {
  imagePath,
  policyPath: join(pack, 'policy.json'),
  imageId: 'terms',
  principal: 'box:reader',
  pins,
});
const config = join(dir, 'knolo-mcp.json');
assert.equal((await json(config)).mounts.length, 1);
const servers = new McpServers({ directory: dir });
await servers.save('knolo', entry);
await servers.setEnabled('knolo', true);
const [s] = await servers.status({ signal: AbortSignal.timeout(20000) });
assert.equal(s.state, 'connected');
assert.deepEqual(s.tools.sort(), ['knolo_get', 'knolo_search', 'knolo_status', 'knolo_verify']);
const { app, deviceName, settings } = await openLocal();
async function one(row, profile, providerKey, query) {
  const [number] = row;
  const workspace = resolve('workspace-' + number);
  await mkdir(workspace);
  const started = performance.now();
  const before = await readdir(auditDir);
  const artifact = { number, task: task(row, query), requests: [], hit: null, answer: null, stop: null };
  const abort = new AbortController();
  let pending, permission;
  const run = new AgentKernel().run({
    directory: resolve('agent-' + number),
    workspace,
    profile,
    providerKey,
    ...artifact.task,
    resources: { mcp: await servers.forRun() },
    signal: AbortSignal.any([abort.signal, AbortSignal.timeout(150000)]),
    runtimeEnvironment: { PI_OFFLINE: '1', PI_SKIP_VERSION_CHECK: '1', PI_TELEMETRY: '0' },
    waitForInteraction: async (id) => {
      assert.equal(id, permission?.id);
      const decision = permission.decision;
      permission = undefined;
      return decision;
    },
  });
  try {
    for await (const { type, part, interaction } of run) {
      if (type === 'interaction.requested') {
        let args;
        try {
          args = JSON.parse(interaction.details);
        } catch {
          args = null;
        }
        const permitted =
          interaction.kind === 'permission' &&
          pending?.id === interaction.toolPartId &&
          allowed(row, pending.name, args) &&
          (!query || args.query === query) &&
          artifact.requests.length === 0;
        if (permitted) assert.deepEqual(JSON.parse(pending.input), args);
        artifact.requests.push({
          name: pending?.name ?? 'unknown',
          args: pending?.name === searchName ? args : null,
          allowed: permitted,
        });
        permission = { id: interaction.id, decision: permitted ? 'allow' : 'deny' };
        if (artifact.requests.length > 1 || interaction.kind !== 'permission') {
          artifact.stop = 'unexpected-interaction';
          abort.abort();
        }
      }
      if (part?.type === 'text' && part.status === 'completed') artifact.answer = part.text;
      if (part?.type !== 'tool') continue;
      pending = part;
      if (part.status === 'completed') {
        assert.equal(part.name, searchName);
        assert.equal(artifact.requests[0]?.allowed, true);
        const data = JSON.parse(part.summary);
        assert.equal(data.hits.length, 1);
        assert.equal(data.receipts.length, 1);
        const [hit] = data.hits;
        assert.equal(hit.stateRoot, pins.stateRoot);
        assert.equal(hit.imageId, mount.id);
        assert.match(hit.receiptId, /^qr_[0-9a-f]{24}$/);
        artifact.hit = hit;
      }
    }
  } catch (e) {
    if (!artifact.stop) throw e;
  }
  const after = (await readdir(auditDir)).filter((x) => !before.includes(x));
  if (artifact.hit) {
    const { receiptId } = artifact.hit;
    assert.deepEqual(after, [receiptId + '.json']);
    const bundle = join(output, number + '-bundle.json');
    assert.equal(cliRun('receipt', 'export', receiptId, '--config', config, '--out', bundle).ok, true);
    const receipt = (await json(bundle)).receipt;
    assert.deepEqual(receipt, await json(join(auditDir, after[0])));
    assert.equal(receipt.query, artifact.requests[0].args.query);
    const verified = cliRun('receipt', 'verify', bundle, '--pack', imagePath);
    assert.equal(verified.ok, true);
    assert.equal(verified.receiptId, receiptId);
    assert.equal(verified.byteSha256, pins.sha256);
    const cite = cliRun('receipt', 'cite', bundle, '--pack', imagePath);
    assert.equal(cite.pack.stateRoot, pins.stateRoot);
    await store(number + '-proof', { verified, cite });
  } else assert.deepEqual(after, []);
  artifact.elapsedMs = Math.round(performance.now() - started);
  await store(number, artifact);
  console.log(
    number,
    artifact.requests.map((x) => (x.allowed ? x.args.query : 'denied')).join(','),
    artifact.hit?.receiptId || 'no-search',
    JSON.stringify(artifact.answer)?.slice(0, 60),
    artifact.elapsedMs,
    'ms',
  );
}
try {
  const { baseUrl, providerKey, modelId, contextWindow, outputTokenLimit } = app.models.endpoint(id);
  assert.equal(new URL(baseUrl).hostname, '127.0.0.1');
  const profile = {
    baseUrl,
    modelId,
    contextWindow,
    outputTokenLimit,
    toolMode: 'confirm',
    thinkingLevel: 'off',
  };
  await store('session', {
    planHash,
    pins,
    deviceName,
    settings,
    modelId,
    modelRevision: revision,
    modelBytesSha256: pinned,
    sparkCommit: commit,
    tools: s.tools,
    thinkingLevel: 'off',
    toolMode: 'confirm',
    node: process.version,
    os: process.platform,
    arch: process.arch,
    server: (await json(join(knolo, 'packages/mcp/package.json'))).version,
    cli: (await json(join(knolo, 'packages/cli/package.json'))).version,
  });
  if (routing) {
    await store('route', { extraHash, rule: 'one card has a literal signal' });
    for (const row of items) {
      const query = route(row, index.entries);
      if (query) await one(row, profile, providerKey, query);
    }
  } else for (const row of plan.items) await one(row, profile, providerKey);
} finally {
  await app.close();
}
