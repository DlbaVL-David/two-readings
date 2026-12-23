import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync,
  renameSync, rmSync, writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mountKnowledgeImageV5 } from '@knolo/core';
import { searchAll } from './mcp.mjs';

const root = dirname(fileURLToPath(import.meta.url));
const archive = join(root, 'evidence');
const pkg = join(root, 'node_modules', '@knolo');
const cli = join(pkg, 'cli', 'bin', 'knolo.mjs');
const box = join(pkg, 'box', 'bin', 'knolo-box.mjs');
const server = join(pkg, 'mcp', 'bin', 'knolo-mcp.mjs');
const hash = (data) => createHash('sha256').update(data).digest('hex');
const read = (dir, file) => readFileSync(join(dir, file));
const json = (dir, file) => JSON.parse(read(dir, file).toString('utf8'));
const write = (dir, file, data) => writeFileSync(join(dir, file), data, { flag: 'wx' });
const save = (dir, file, data) => write(dir, file, JSON.stringify(data, null, 2) + '\n');

function mkdir(parent, name) {
  const folder = join(parent, name);
  mkdirSync(folder);
  return folder;
}

export async function isolated(fn) {
  const scratch = mkdtempSync(join(root, '.run-'));
  try {
    return await fn(scratch);
  } finally {
    rmSync(scratch, { recursive: true, force: true, maxRetries: 5, retryDelay: 150 });
  }
}

// Use absolute Node and package entry points. Never inherit a real HOME,
// server config, npm settings, or the calling process's agent identity.
function environment(home) {
  const tmp = join(home, 'tmp');
  mkdirSync(tmp, { recursive: true });
  const env = {
    HOME: home, USERPROFILE: home, TMP: tmp, TEMP: tmp, TMPDIR: tmp,
    GROK_HOME: home, TZ: 'UTC', LANG: 'en_US.UTF-8', LC_ALL: 'en_US.UTF-8',
  };
  if (process.platform === 'win32') {
    env.SystemRoot = process.env.SystemRoot;
    env.WINDIR = process.env.WINDIR;
    env.HOMEDRIVE = home.slice(0, 2);
    env.HOMEPATH = home.slice(2);
    env.APPDATA = join(home, 'AppData');
    env.LOCALAPPDATA = join(home, 'LocalAppData');
  }
  return env;
}

function command(home, entry, ...args) {
  try {
    return execFileSync(process.execPath, [entry, ...args], {
      cwd: home, env: environment(home), stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 30_000, windowsHide: true, maxBuffer: 4 * 1024 * 1024,
    });
  } catch (error) {
    const action = args.slice(0, args[0] === 'receipt' ? 2 : 1).join(' ');
    throw new Error(action + ' failed (' + (error.code ?? error.status) + ')');
  }
}

function versions() {
  const expected = json(root, 'package.json').dependencies;
  for (const [name, version] of Object.entries(expected)) {
    assert.equal(json(join(root, 'node_modules', name), 'package.json').version, version, name);
  }
  return expected;
}

export function loadCards(dir = root) {
  const rows = json(dir, 'queries.json');
  assert.ok(Array.isArray(rows) && rows.length > 0 && rows.length <= 8);
  for (const field of ['id', 'slug', 'query']) {
    assert.equal(new Set(rows.map((r) => r[field])).size, rows.length, 'duplicate ' + field);
  }
  const cards = rows.map(({ id, slug, query }) => {
    assert.match(id, /^[a-z][a-z0-9-]*$/);
    assert.match(slug, /^[a-z][a-z0-9-]*$/);
    assert.match(query, /^[a-z]{3,64}$/);
    const source = 'source/' + slug + '/SKILL.md';
    assert.ok(lstatSync(join(dir, 'source', slug)).isDirectory());
    assert.ok(lstatSync(join(dir, source)).isFile());
    const raw = read(dir, source);
    const text = new TextDecoder('utf-8', { fatal: true }).decode(raw);
    assert.ok(!text.includes('\r') && raw.equals(Buffer.from(text)), source + ' needs UTF-8 LF');
    assert.ok(text.split('\n').includes('Lookup: ' + query), source + ' lookup');
    const locator = 'lines 1-' + text.split('\n').length;
    const excerpt = 'source: ' + source + '\nlocator: ' + locator + '\n\n' + text.trim();
    assert.ok(Buffer.byteLength(excerpt) <= 1600, source + ' exceeds the MCP excerpt budget');
    return { id, slug, query, source, sourceSha256: hash(raw), locator, excerpt, raw };
  });
  assert.deepEqual(readdirSync(join(dir, 'source')).sort(), cards.map((r) => r.slug).sort());
  return cards;
}

export function build(work, cards) {
  const publisher = mkdir(work, 'publisher');
  const sources = mkdir(publisher, 'source');
  for (const card of cards) write(mkdir(sources, card.slug), 'SKILL.md', card.raw);
  const imageDir = join(publisher, 'image');
  const exported = join(publisher, 'export');
  // Copy only listed public text files. No other directory is a build input.
  save(publisher, 'box.json', {
    output: imageDir, grokHome: publisher, agents: ['box'],
    scopes: {
      skills: { roots: [sources] }, files: { roots: [] },
      memory: { roots: [] }, transcripts: { roots: [] },
    },
  });
  const config = join(publisher, 'box.json');
  command(publisher, box, 'build', '--config', config);
  const pins = json(imageDir, 'pins.json');
  assert.deepEqual(Object.keys(pins.scopes), ['skills']);
  assert.deepEqual(pins.skipped, []);
  const { sha256, stateRoot, sourceDigest } = pins.scopes.skills;
  command(publisher, box, 'export', '--config', config, '--scope', 'skills',
    '--license', 'Apache-2.0', '--out', exported);
  const report = json(exported, 'export-report.json');
  const image = read(exported, 'skills.v5');
  assert.equal(report.ok, true);
  assert.equal(report.license, 'Apache-2.0');
  assert.deepEqual(report.overrides, []);
  assert.deepEqual(report.findings, []);
  assert.equal(report.images.length, 1);
  const { path: destination, ...imageReport } = report.images[0];
  assert.equal(destination, join(exported, 'skills.v5'));
  assert.deepEqual(imageReport, {
    scope: 'skills', sha256, stateRoot, bytes: image.length, chunks: cards.length,
  });
  assert.deepEqual(image, read(imageDir, 'skills.v5'));
  assert.equal(hash(image), sha256);
  return {
    pin: { sha256, stateRoot, sourceDigest, bytes: image.length, chunks: cards.length },
    image, policy: read(imageDir, 'policy.json'),
  };
}

function checkImage(home, pin, cards) {
  const bytes = read(home, 'skills.v5');
  assert.equal(hash(bytes), pin.sha256, 'image byte pin');
  assert.equal(bytes.length, pin.bytes);
  const image = mountKnowledgeImageV5(bytes);
  assert.equal(image.stateRoot, pin.stateRoot);
  assert.equal(image.objects.length, cards.length);
  assert.equal(pin.chunks, cards.length);
  for (const card of cards) {
    const object = image.objects.find((o) => o.meta?.path === card.source);
    assert.equal(object?.kind, 'chunk', card.source);
    assert.equal(object.meta.scope, 'skills');
    assert.equal(object.meta.locator, card.locator);
    assert.deepEqual(Buffer.from(object.bytes), Buffer.from(card.excerpt), card.source);
  }
  const output = command(home, cli, 'verify', 'skills.v5');
  const check = JSON.parse(output);
  assert.equal(check.verified, true);
  assert.equal(check.stateRoot, pin.stateRoot);
  return { output, commitDigest: check.commitDigest, objects: image.objects };
}

function locations(id) {
  return {
    bundle: 'receipts/' + id + '.json',
    verification: 'verify/' + id + '.txt',
    citation: 'cite/' + id + '.txt',
  };
}

function evaluate(home, card, pin, image) {
  const { id, slug, query, source, sourceSha256, excerpt } = card;
  const paths = locations(id);
  const bytes = read(home, paths.bundle);
  const bundle = JSON.parse(bytes);
  const record = bundle.receipt;
  const { receiptId } = record;
  const { planRoot, resultRoot } = record.queryResult;
  const objectId = image.objects.find((o) => o.meta.path === source).id;
  const pack = { byteSha256: pin.sha256, stateRoot: pin.stateRoot };
  assert.equal(bundle.version, 'knolo-receipt-bundle-v1');
  assert.equal(bundle.type, 'openclaw-knolo-query-v1');
  assert.deepEqual(bundle.pack, pack);
  assert.deepEqual(bundle.policy, json(home, 'policy.json'));
  assert.equal(bundle.principal, 'box:reader');
  assert.equal(record.imageId, 'terms');
  assert.deepEqual(record.caller, { agentId: 'editor', sessionId: 'continuity-reader' });
  assert.match(receiptId, /^qr_[0-9a-f]{24}$/);
  assert.equal(record.query, query, id + ' query');
  assert.equal(record.match, 'all');
  assert.equal(record.hitCount, 1);
  assert.equal(record.queryResult.plan.limit, pin.chunks);
  assert.deepEqual(record.queryResult.plan.textQuery, {
    mode: 'all', terms: [{ text: query, phrase: false }], rank: 'relevance',
  });
  assert.deepEqual(record.queryResult.hits, [{ objectId, kind: 'chunk' }]);
  assert.deepEqual(record.returned, [{ objectId, start: 0, end: Buffer.byteLength(excerpt) }]);
  const verify = command(home, cli, 'receipt', 'verify', paths.bundle, '--pack', 'skills.v5');
  const cite = command(home, cli, 'receipt', 'cite', paths.bundle, '--pack', 'skills.v5');
  assert.deepEqual(JSON.parse(verify), {
    ok: true, version: bundle.version, type: bundle.type, receiptId, ...pack,
    principal: 'box:reader', redactedCaller: false, integrity: 'record-and-replay', decision: 'allow',
  });
  assert.deepEqual(JSON.parse(cite), {
    version: 'knolo-verified-answer-v1', bundleSha256: 'sha256-' + hash(bytes), pack,
  });
  const entry = {
    id, query, slug, source, sourceSha256, receiptId, objectId, planRoot, resultRoot,
    match: record.match, excerpt, ...paths,
  };
  return { entry, verify, cite };
}

function indexFor(pin, entries) {
  for (const key of ['objectId', 'receiptId']) {
    assert.equal(new Set(entries.map((e) => e[key])).size, entries.length, 'duplicate ' + key);
  }
  return { version: 1, license: 'Apache-2.0', packages: versions(), pin, entries };
}

function copyPin(home, pack) {
  write(home, 'skills.v5', pack.image);
  write(home, 'policy.json', pack.policy);
  mkdir(home, 'receipts');
}

export async function capture(work, cards) {
  const pack = build(work, cards);
  const { pin } = pack;
  const home = mkdir(work, 'reader');
  copyPin(home, pack);
  const image = checkImage(home, pin, cards);
  const mount = JSON.parse(command(home, cli, 'mount', 'add', 'sha256:' + pin.sha256,
    '--path', 'skills.v5', '--policy', 'policy.json', '--config', 'mcp.json',
    '--id', 'terms', '--agent', 'editor', '--audit-dir', 'audit'));
  assert.equal(mount.ok, true);
  assert.equal(mount.principal, 'box:reader');
  assert.equal(mount.stateRoot, pin.stateRoot);
  const hits = await searchAll({
    server, cwd: home, env: environment(home), pin, cards, commitDigest: image.commitDigest,
  });

  // Archive only portable artifacts. Mount configs and Box's export report
  // contain absolute paths and never leave the temporary directory.
  const output = mkdir(work, 'capture');
  copyPin(output, pack);
  mkdir(output, 'verify');
  mkdir(output, 'cite');
  save(output, 'pin.json', pin);
  write(output, 'verify.txt', image.output);
  const entries = cards.map((card, i) => {
    const hit = hits[i];
    const { bundle } = locations(card.id);
    const exported = JSON.parse(command(home, cli, 'receipt', 'export', hit.receiptId,
      '--config', 'mcp.json', '--out', bundle));
    assert.equal(exported.ok, true);
    assert.deepEqual(json(home, bundle).receipt, json(home, 'audit/' + hit.receiptId + '.json'));
    const { entry, verify, cite } = evaluate(home, card, pin, image);
    for (const [key, value] of Object.entries(hit)) assert.equal(entry[key], value);
    write(output, bundle, read(home, bundle));
    write(output, entry.verification, verify);
    write(output, entry.citation, cite);
    return entry;
  });
  const index = indexFor(pin, entries);
  save(output, 'index.json', index);
  return { output, index };
}

function checkInventory(folder, cards) {
  const expected = [
    'index.json', 'pin.json', 'policy.json', 'skills.v5', 'verify.txt',
    ...cards.flatMap((card) => Object.values(locations(card.id))),
  ];
  const actual = [];
  function walk(dir, prefix) {
    for (const file of readdirSync(dir, { withFileTypes: true })) {
      if (file.isDirectory()) walk(join(dir, file.name), prefix + file.name + '/');
      else {
        assert.ok(file.isFile(), 'expected a plain evidence file');
        actual.push(prefix + file.name);
      }
    }
  }
  walk(folder, '');
  assert.deepEqual(actual.sort(), expected.sort(), 'portable evidence inventory');
  for (const file of actual) {
    const bytes = read(folder, file);
    assert.ok(bytes.length > 0, file + ' is empty');
    for (const token of [root, JSON.stringify(root).slice(1, -1), '.run-']) {
      assert.ok(!bytes.includes(token), file + ' contains a local path');
    }
  }
}

export function verifyStored(work, folder, cards) {
  checkInventory(folder, cards);
  const pin = json(folder, 'pin.json');
  // The offline reviewer receives no original audit directory or MCP config.
  const home = mkdir(work, 'offline reviewer');
  copyPin(home, { image: read(folder, 'skills.v5'), policy: read(folder, 'policy.json') });
  const image = checkImage(home, pin, cards);
  assert.deepEqual(image.output, read(folder, 'verify.txt'), 'image verification output');
  const entries = cards.map((card) => {
    const { bundle } = locations(card.id);
    write(home, bundle, read(folder, bundle));
    const { entry, verify, cite } = evaluate(home, card, pin, image);
    assert.deepEqual(verify, read(folder, entry.verification), card.id + ' verification output');
    assert.deepEqual(cite, read(folder, entry.citation), card.id + ' citation output');
    return entry;
  });
  const index = indexFor(pin, entries);
  assert.deepEqual(index, json(folder, 'index.json'), 'index must describe the verified bundles');
  return index;
}

function equalBuilds(left, right) {
  // Every actual search gets a new receipt ID, timestamp and duration.
  const stable = (index) => index.entries.map(({ receiptId, ...entry }) => entry);
  assert.deepEqual(left.pin, right.pin, 'independent rebuild pin');
  assert.deepEqual(stable(left), stable(right), 'fresh MCP lookup differs from the archive');
}

export async function replay() {
  const cards = loadCards();
  return isolated(async (work) => {
    const stored = verifyStored(work, archive, cards);
    const fresh = await capture(mkdir(work, 'fresh build'), cards);
    equalBuilds(stored, fresh.index);
    for (const name of ['skills.v5', 'policy.json']) {
      assert.deepEqual(read(archive, name), read(fresh.output, name), name + ' rebuild');
    }
    return stored;
  });
}

async function record() {
  assert.ok(!existsSync(archive), 'evidence already exists. Use npm run replay.');
  const cards = loadCards();
  return isolated(async (work) => {
    const fresh = await capture(mkdir(work, 'first build'), cards);
    const stored = verifyStored(work, fresh.output, cards);
    const second = build(mkdir(work, 'second build'), cards);
    assert.deepEqual(stored.pin, second.pin);
    assert.deepEqual(read(fresh.output, 'skills.v5'), second.image);
    assert.deepEqual(read(fresh.output, 'policy.json'), second.policy);
    assert.ok(!existsSync(archive), 'evidence appeared during the run');
    renameSync(fresh.output, archive);
    return stored;
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = process.argv.slice(2);
    assert.ok(!args.length || (args.length === 1 && args[0] === '--record'), 'usage: node replay.mjs [--record]');
    const result = await (args.length ? record() : replay());
    console.log('Image SHA-256', result.pin.sha256);
    console.log('State root', result.pin.stateRoot);
    for (const e of result.entries) console.log('PASS', e.query, e.source, e.receiptId);
    console.log('PASS', result.entries.length, 'unique senses, matching text, verified receipts and byte-identical rebuild');
  } catch (error) {
    console.error('Replay failed.', error.message.split('\n')[0].replaceAll(root, '<project>'));
    process.exitCode = 1;
  }
}
