import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { choices, fields, hash, plan, planHash } from './plan.mjs';

// The only information given to the model is the scene, the marked word
// and two editorial cards. Reference labels are used at scoring time.
export const output = {
  type: 'object',
  properties: { pick: { type: 'string', enum: ['A', 'B', 'X'] } },
  required: ['pick'],
  additionalProperties: false,
};
export function input(row, entries, flip) {
  const [, term, scene] = row;
  const pair = choices(row).map(([query, label]) => {
    const e = entries.find((x) => x.query === query);
    const { source, english, signals } = fields(e);
    assert.equal(source, term);
    return { query, receipt: e.receiptId, english, signals, label };
  });
  if (flip) pair.reverse();
  const messages = [
    {
      role: 'system',
      content:
        '根据一句中文台词判断指定词的含义。两张词卡都是真实可用的项目词条，不能单凭词本身决定。先读场景，再判断是否有足够的信息。只选一个明确符合场景的词义 A 或 B。两种解释都说得通，或没有足够信息时，选 X。选项顺序与答案无关。',
    },
    {
      role: 'user',
      content: [
        '待判词：' + term,
        '场景：' + scene,
        ...pair.map(
          (c, i) =>
            'AB'[i] + '  ' + c.label + ' · ' + c.english + ' · 上下文示例：' + c.signals.join('、'),
        ),
        'X  信息不足，留给译者',
      ].join('\n'),
    },
  ];
  return { pair, messages };
}
export async function checkCards(pack) {
  const { isolated, loadCards, verifyStored } = await import(pathToFileURL(resolve(pack, 'replay.mjs')));
  const index = await isolated((dir) => verifyStored(dir, join(pack, 'evidence'), loadCards()));
  assert.equal(index.pin.sha256, 'dffefe230ab02379f453be5f92f6ee2def9c17935f7c7c86ee1c9b15b25aac3a');
  return index;
}
export function requestDigest(model, messages) {
  const body = {
    model,
    messages,
    stream: false,
    temperature: 0,
    seed: 42,
    max_tokens: 96,
    chat_template_kwargs: { enable_thinking: false },
    response_format: {
      type: 'json_schema',
      json_schema: { name: 'decision', strict: true, schema: output },
    },
  };
  return hash(JSON.stringify(body));
}
export function pickOf(r, pair) {
  if (r.finish !== 'stop' || typeof r.raw !== 'string') return 'invalid';
  let parsed;
  try {
    parsed = JSON.parse(r.raw);
  } catch {
    return 'invalid';
  }
  if (!parsed || Object.keys(parsed).length !== 1 || !output.properties.pick.enum.includes(parsed.pick))
    return 'invalid';
  return parsed.pick === 'X' ? null : pair[parsed.pick === 'A' ? 0 : 1].query;
}
export function compare(row, log, index, model) {
  const [number, word, scene, reference, group] = row;
  assert.equal(log.number, number);
  assert.equal(log.calls.length, 2);
  const { pair } = input(row, index.entries, false);
  const picks = log.calls.map((r, i) => {
    const { pair, messages } = input(row, index.entries, i === 1);
    assert.deepEqual(
      r.receipts,
      pair.map((x) => x.receipt),
    );
    assert.equal(r.requestSha256, requestDigest(model, messages));
    assert.ok(Number.isInteger(r.ms) && r.ms >= 0);
    assert.equal(typeof r.raw, 'string');
    assert.ok(['stop', 'length'].includes(r.finish));
    const { prompt_tokens, completion_tokens, total_tokens } = r.usage;
    assert.ok(Number.isInteger(prompt_tokens) && prompt_tokens > 0);
    assert.ok(Number.isInteger(completion_tokens) && completion_tokens >= 0 && completion_tokens <= 96);
    assert.equal(total_tokens, prompt_tokens + completion_tokens);
    return pickOf(r, pair);
  });
  const signals = pair.map((c) => ({
    query: c.query,
    words: c.signals.filter((s) => scene.includes(s)),
  }));
  const matches = signals.filter((c) => c.words.length);
  const literal = matches.length === 1 ? matches[0].query : null;
  const reason = picks.includes('invalid')
    ? 'invalid'
    : picks[0] !== picks[1]
      ? 'order'
      : picks[0] === null
        ? 'abstain'
        : 'agreed';
  const agreed = reason === 'agreed' ? picks[0] : null;
  const proposal = agreed && literal === agreed ? agreed : null;
  const outcome = proposal
    ? 'candidate'
    : reason !== 'agreed'
      ? reason
      : matches.length === 0
        ? 'no-clue'
        : matches.length > 1
          ? 'conflict'
          : 'mismatch';
  const format = (k) =>
    k === null ? 'HOLD' : k === 'invalid' ? 'INVALID' : pair.find((c) => c.query === k).english;
  return {
    number,
    word,
    scene,
    group,
    reference,
    expected: format(reference),
    pair,
    signals,
    picks,
    first: picks[0] === 'invalid' ? null : picks[0],
    literal,
    agreed,
    proposal,
    outcome,
    runs: picks.map(format),
    answer: format(proposal),
    raw: log.calls.map((x) => x.raw),
    ms: log.calls.map((x) => x.ms),
  };
}
export function score(rows, key) {
  const count = (f) => rows.filter(f).length;
  return {
    correct: count((r) => r[key] !== null && r[key] === r.reference),
    wrong: count((r) => r[key] !== null && r[key] !== r.reference),
    missed: count((r) => r[key] === null && r.reference !== null),
    held: count((r) => r[key] === null && r.reference === null),
  };
}
const holdout = readFileSync(new URL('holdout.json', import.meta.url));
export const extraHash = hash(holdout);
assert.equal(extraHash, '0e7e1981a68e6bae32458514267a4a832c080faaea65f915575fb79156068ac5');
export const items = [...plan.items, ...JSON.parse(holdout).items];
export function summaryOf(record, index) {
  assert.equal(record.planHash, planHash);
  assert.equal(record.extraHash, extraHash);
  assert.equal(record.settings.model, 'spark-x2.6-1.7b');
  assert.equal(record.settings.revision, '547ea7e236a6021ff027eab8e393f1bc38b6de81');
  assert.equal(record.settings.spark, '45b8d5fa06f744e035667becd115bef1b1b212e1');
  assert.equal(
    record.settings.modelSha256,
    '7abd9859c10924be3c583945456fa9b25d0569484876105a7b7376f7938fffb7',
  );
  assert.deepEqual(record.pin, index.pin);
  assert.equal(record.rows.length, items.length);
  const rows = items.map((item, i) => compare(item, record.rows[i], index, record.settings.model));
  const scores = Object.fromEntries(
    ['literal', 'first', 'agreed', 'proposal'].map((k) => [k, score(rows, k)]),
  );
  return { scores, rows };
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [file, pack] = process.argv.slice(2);
  const index = await checkCards(resolve(pack));
  const { rows, scores } = summaryOf(JSON.parse(readFileSync(file, 'utf8')), index);
  console.table(
    rows.map(({ number, expected, runs, answer, outcome }) => ({
      number,
      expected,
      forward: runs[0],
      reverse: runs[1],
      answer,
      outcome,
    })),
  );
  console.table(scores);
}
