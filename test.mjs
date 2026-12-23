import assert from 'node:assert/strict';
import { copyFileSync, cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { verifyKnoloReceiptBundleV1 } from '@knolo/core';
import { build, capture, isolated, loadCards, replay, verifyStored } from './replay.mjs';

const root = dirname(fileURLToPath(import.meta.url));
const evidence = join(root, 'evidence');

function inventory(folder) {
  const index = JSON.parse(readFileSync(join(folder, 'index.json')));
  return new Map([
    'index.json', 'pin.json', 'policy.json', 'skills.v5', 'verify.txt',
    ...index.entries.flatMap((r) => [r.bundle, r.verification, r.citation]),
  ].map((file) => [file, readFileSync(join(folder, file))]));
}

function editedCopy(work, slug, update) {
  const input = join(work, '审校 copy');
  mkdirSync(input);
  copyFileSync(join(root, 'queries.json'), join(input, 'queries.json'));
  for (const card of loadCards()) {
    mkdirSync(join(input, 'source', card.slug), { recursive: true });
    const text = card.raw.toString('utf8');
    writeFileSync(join(input, card.source), card.slug === slug ? update(text) : text);
  }
  return loadCards(input);
}

test('replay all published receipts and rebuild without overwriting any of them', async () => {
  const before = inventory(evidence);
  const index = await replay();
  assert.equal(index.entries.length, 8);
  assert.equal(index.pin.chunks, 8);
  assert.deepEqual(inventory(evidence), before);
});

test('different senses of the same written form resolve to different source objects', () => {
  const { entries } = JSON.parse(readFileSync(join(evidence, 'index.json')));
  const byId = new Map(entries.map((r) => [r.id, r]));
  for (const [left, right, term] of [
    ['season', 'name', '小满'],
    ['lamp', 'street', '红灯'],
    ['camera', 'wall', '旧相机'],
    ['studio', 'road', '南街'],
  ]) {
    const a = byId.get(left);
    const b = byId.get(right);
    for (const entry of [a, b]) {
      assert.ok(entry.excerpt.split('\n').includes('Source: ' + term));
    }
    assert.notEqual(a.objectId, b.objectId);
    assert.notEqual(a.receiptId, b.receiptId);
  }
});

test('a second matching card is detected instead of hiding it behind a top-one search', () =>
  isolated(async (work) => {
    const cards = editedCopy(work, 'given-name', (text) => text + '\nSee calendar notes.\n');
    await assert.rejects(capture(work, cards), /season must find exactly one sense/);
  }));

test('a later editorial revision needs a new image and new receipts', () =>
  isolated((work) => {
    const cards = editedCopy(work, 'solar-term', (text) => text.replace('Grain Buds', 'Early Grain'));
    assert.throws(() => verifyStored(work, evidence, cards), /solar-term/);
    const updated = build(work, cards);
    const previous = JSON.parse(readFileSync(join(evidence, 'receipts/season.json')));
    assert.notEqual(updated.pin.stateRoot, previous.pack.stateRoot);
    assert.throws(() => verifyKnoloReceiptBundleV1(previous, updated.image));
  }));

for (const [folder, extension, reason] of [
  ['receipts', 'json', /season query/],
  ['verify', 'txt', /season verification output/],
  ['cite', 'txt', /season citation output/],
]) {
  test('reject a valid ' + folder + ' file paired with the wrong sense', () =>
    isolated((work) => {
      const copy = join(work, 'review copies');
      cpSync(evidence, copy, { recursive: true });
      copyFileSync(join(copy, folder, 'name.' + extension), join(copy, folder, 'season.' + extension));
      assert.throws(() => verifyStored(work, copy, loadCards()), reason);
    }));
}
