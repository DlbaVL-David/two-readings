import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { terminology, inspectText, exportLedger, checkLedger, opening, uncertain } from './model.mjs';

const read = p => readFileSync(new URL(p, import.meta.url),'utf8');
const index = JSON.parse(read('../evidence/index.json'));
const pack = terminology(index);
const inspect = text => inspectText(pack, text);
const edit = (decision, note = '') => ({decision, note});

test('all eight readings come from paired retrieved cards', () => {
  assert.deepEqual([...pack.pairs.keys()], ['小满', '红灯', '旧相机', '南街']);
  for (const c of pack.entries) {
    assert.ok(c.excerpt.includes('\nEnglish: ' + c.english + '\n'));
    assert.ok(c.excerpt.endsWith(read('../' + c.source).trim()));
  }
  assert.equal(opening,read('passage.txt').trim());
  const rows = inspect(opening);
  assert.deepEqual(rows.map(r => r.suggestion), [
    'season','road','studio','name','lamp','street','wall','camera',null,'season',
  ]);
  assert.deepEqual(rows.map(r => r.line),[1,1,2,3,4,5,6,7,8,9]);
  assert.equal(exportLedger(pack,opening).rows.filter(r => r.english).length,0);
});

test('a hint cannot cross the punctuation boundary', () => {
  const text = '小满那天，小满向我招手。红灯；隔壁是暗房，路口的红灯变成绿灯。';
  const rows = inspect(text);
  assert.deepEqual(rows.map(r=>r.suggestion),['season','name',null,'street']);
  assert.deepEqual(rows[2].candidates,[{id:'lamp',signals:[]},{id:'street',signals:[]}]);
});

test('hold conflicts, missing cues, repetitions, negation, questions and quotes', () => {
  assert.deepEqual(inspect(uncertain).map(r => r.why), [
    'conflict','absent','conflict','repeated','repeated','caution','caution','one',
  ]);
  for (const text of ['“小满那天”', '不是小满那天','小满那天？','可能是明年小满']) {
    assert.equal(inspect(text)[0].suggestion,null);
  }
});

test('two occurrences in a clause can carry distinct decisions',() => {
  const text = '那天小满朝小满招手。';
  const ledger = exportLedger(pack,text,[edit('season','Supplied date list'),edit('name','Named in script')]);
  assert.deepEqual(ledger.rows.map(r => r.english),['Grain Buds','Xiaoman']);
  assert.equal(ledger.references.length,2);
  assert.notEqual(ledger.rows[0].receiptId,ledger.rows[1].receiptId);
  assert.notEqual(ledger.rows[0].start,ledger.rows[1].start);
  assert.deepEqual(checkLedger(pack,ledger),ledger);
});

test('line numbers and UTF-16 slices survive astral characters, BOM and mixed line breaks',() => {
  const text = '\ufeff🎞小满那天。\r\n\r\n南街照相馆。\n🪧路口的红灯。\r父亲留下的旧相机。';
  const rows = inspect(text);
  assert.equal(rows[0].start,3);
  assert.deepEqual(rows.map(r=>r.line),[1,3,4,5]);
  for (const r of rows) assert.equal(text.slice(r.start,r.end),r.term);
  assert.equal(exportLedger(pack,text).text,text);
});

test('overrides need a reason, while unresolved questions have no chosen receipt', () => {
  for (const passage of ['小满那天。','小满。']) {
    assert.throws(()=>exportLedger(pack,passage,[edit('name','  ')]),/override/);
    assert.throws(()=>exportLedger(pack,passage,[edit('street','No')]),/choice/);
  }
  const note = '<b>Check the name</b>';
  const ledger = exportLedger(pack, '小满。',[edit('ask',note)]);
  assert.equal(ledger.rows[0].english,null);
  assert.equal(ledger.rows[0].receiptId,null);
  assert.equal(ledger.references.length,2);
  assert.equal(checkLedger(pack,JSON.parse(JSON.stringify(ledger))).rows[0].note,note);
});

test('both sides are traceable even when neither reading is selected', () => {
  const l = exportLedger(pack, '暗房的红灯映在斑马线上。');
  assert.deepEqual(l.references.map(x=>x.query),['safelight','crosswalk']);
  assert.equal(l.rows[0].suggestion,null);
  const row = l.rows[0];
  assert.deepEqual(row.candidates.map(c=>c.signals),[['暗房'],['斑马线']]);
  for (const ref of l.references) {
    const raw = JSON.parse(read('../evidence/' + ref.verification));
    const cite = JSON.parse(read('../evidence/' + ref.citation));
    assert.equal(raw.receiptId,ref.receiptId);
    assert.equal(cite.pack.stateRoot,l.pin.stateRoot);
    assert.equal(raw.byteSha256,l.pin.sha256);
  }
});

test('recompute every location and reference on import, without assuming key order', () => {
  const original = exportLedger(pack,opening,[edit('season')]);
  assert.deepEqual(checkLedger(pack,Object.fromEntries(Object.entries(original).reverse())), original);
  const mutations = [
    x=>x.pin.sha256='other',x=>x.pin.stateRoot='later',x=>x.text='🎞'+x.text,
    x=>x.format='two-readings/0', x=>x.rows[0].start++,
    x=>x.rows[0].term='晓满',x=>x.rows[0].english='Xiaoman',x=>x.rows[0].receiptId=null,
    x=>x.rows[0].suggestion='name',x=>x.rows[1].candidates.pop(),x=>x.rows.pop(),
    x=>x.rows[2].candidates[0].signals.push('fake'),x=>x.rows[0].decision='ask',
    x=>x.references[0].receiptId=x.references[1].receiptId,x=>x.references[0].objectId='other',
    x=>x.references[0].source='../other',x=>x.references.shift(),x=>x.extra=true,
  ];
  for (const alter of mutations) {
    const data = structuredClone(original);
    alter(data);
    assert.throws(()=>checkLedger(pack,data));
  }
});

test('a legitimate editorial revision is allowed without altering retrieval', () => {
  const original = exportLedger(pack,'暗房里的红灯。',[edit('lamp')]);
  original.rows[0].note = 'Confirmed by picture editor';
  assert.equal(checkLedger(pack,original).rows[0].note,'Confirmed by picture editor');
});

test('bad source formats and unpaired cards fail closed',() => {
  for (const change of [
    x=>x.entries.pop(),
    x=>x.entries[0].query='newword',
    x=>x.entries[0].excerpt=x.entries[0].excerpt.replace('那天|','那天||'),
    x=>x.entries[0].excerpt=x.entries[0].excerpt.replace('Source:','Lang:'),
    x=>x.entries[0].excerpt=x.entries[0].excerpt.replace('Grain Buds','Xiaoman'),
  ]) {
    const copy = structuredClone(index);
    change(copy);
    assert.throws(()=>terminology(copy));
  }
});

test('reject oversized or malformed data and allow passages with zero matches', () => {
  assert.deepEqual(inspect('整条街都安静了。'),[]);
  for (const invalid of [null,'x'.repeat(12001),'小满。'.repeat(251),'小满'+'x'.repeat(599),'\ud83d小满','\u0000']) {
    assert.throws(()=>inspect(invalid));
  }
  assert.throws(()=>exportLedger(pack,'小满',[edit('ask','x'.repeat(401))]));
  assert.throws(()=>checkLedger(pack,{}));
});

