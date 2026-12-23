import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { join } from 'node:path';
import { createInterface } from 'node:readline';

const protocolVersion = '2025-11-25';
const imageId = 'terms';
const reader = 'continuity-reader';

// A single outstanding request keeps this tiny stdio client independent
// of SDK client versions. Only the four documented read-only tools are used.
export async function searchAll({ server, cwd, env, pin, commitDigest, cards }) {
  const child = spawn(process.execPath, [server, '--config', join(cwd, 'mcp.json')], {
    env, cwd, windowsHide: true, timeout: 60_000,
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  const closed = once(child, 'close');
  const lines = createInterface({ input: child.stdout, crlfDelay: Infinity });
  const stream = lines[Symbol.asyncIterator]();
  let nextId = 0;
  child.stderr.resume();
  child.stdin.on('error', () => child.kill());

  function send(message) {
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...message }) + '\n');
  }

  async function request(method, params) {
    const id = ++nextId;
    send({ id, method, params });
    for (;;) {
      const { value, done } = await stream.next();
      assert.ok(!done, 'MCP exited before replying to ' + method);
      const reply = JSON.parse(value);
      assert.equal(reply.jsonrpc, '2.0');
      if (!Object.hasOwn(reply, 'id') && reply.method) continue;
      assert.equal(reply.id, id);
      assert.ok(!reply.error, 'MCP returned an error for ' + method);
      return reply.result;
    }
  }

  async function call(name, args = {}) {
    const result = await request('tools/call', { name, arguments: args });
    assert.ok(!result.isError, name + ' failed');
    assert.deepEqual(JSON.parse(result.content[0].text), result.structuredContent);
    return result.structuredContent;
  }

  const results = [];
  try {
    const hello = await request('initialize', {
      protocolVersion, capabilities: {}, clientInfo: { name: reader, version: '1.0.0' },
    });
    assert.equal(hello.protocolVersion, protocolVersion);
    assert.deepEqual(hello.serverInfo, { name: 'knolo', version: '0.2.4' });
    send({ method: 'notifications/initialized', params: {} });
    const { tools } = await request('tools/list', {});
    assert.deepEqual(tools.map((t) => t.name).sort(), [
      'knolo_get', 'knolo_search', 'knolo_status', 'knolo_verify',
    ]);
    for (const tool of tools) {
      assert.equal(tool.annotations.readOnlyHint, true);
      assert.equal(tool.annotations.destructiveHint, false);
    }
    const { stateRoot } = pin;
    const status = await call('knolo_status');
    assert.deepEqual(status.mounts, [{ imageId, stateRoot, source: 'local', status: 'ready' }]);
    const checked = await call('knolo_verify', { imageId });
    assert.deepEqual(checked.results, [{
      imageId, byteSha256: pin.sha256, stateRoot, commitDigest, valid: true,
    }]);

    for (const card of cards) {
      // Request the entire corpus, so limit=1 cannot hide an ambiguous match.
      const search = await call('knolo_search', {
        query: card.query, limit: cards.length, imageIds: [imageId],
      });
      assert.equal(search.hits.length, 1, card.id + ' must find exactly one sense');
      const hit = search.hits[0];
      const { objectId, planRoot, resultRoot, receiptId } = hit;
      assert.match(receiptId, /^qr_[0-9a-f]{24}$/);
      assert.deepEqual(search.receipts, [{
        imageId, stateRoot, receiptId, planRoot, resultRoot, match: 'all',
      }]);
      const object = {
        imageId, objectId, kind: 'chunk', stateRoot,
        start: 0, end: Buffer.byteLength(card.excerpt),
      };
      assert.deepEqual(hit, {
        ...object, receiptId, planRoot, resultRoot, match: 'all', excerpt: card.excerpt,
      }, card.id + ' search excerpt');
      const received = await call('knolo_get', { imageId, objectId, stateRoot });
      assert.deepEqual(received, { ...object, content: card.excerpt }, card.id + ' original text');
      results.push({ objectId, receiptId, planRoot, resultRoot });
    }
  } finally {
    child.stdin.end();
    const timer = setTimeout(() => child.kill(), 3_000);
    try {
      const [code] = await closed;
      assert.equal(code, 0, 'MCP server did not exit cleanly');
    } finally {
      clearTimeout(timer);
      lines.close();
    }
  }
  return results;
}
