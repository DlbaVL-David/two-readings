// This module is shared verbatim by the browser and the command-line reviewer.
// Character ranges are zero-based UTF-16 [start, end) in the unmodified text.
export function terminology(index) {
  const entries = index.entries.map((entry) => {
    const parts = entry.excerpt.split('\n\n');
    const [header, heading, fields, en, zh, scope] = parts;
    const expected = ['Lookup', 'Source', 'English', 'Signals'];
    const values = fields?.split('\n') ?? [];
    if (parts.length !== 6 || !header.startsWith('source: ' + entry.source + '\nlocator: lines ') ||
        !heading.startsWith('# ') || values.length !== 4 || !en || !zh || !scope.startsWith('Scope: ') ||
        values.some((v, i) => !v.startsWith(expected[i] + ': ') || !v.split(': ').slice(1).join(': ').trim())) {
      throw Error('Invalid card format: ' + entry.id);
    }
    const [lookup, term, english, cues] = values.map(v => v.slice(v.indexOf(': ') + 2));
    const signals = cues.split('|');
    if (lookup !== entry.query || signals.some(s => !s || s !== s.trim()) ||
        new Set(signals).size !== signals.length || term.trim() !== term) {
      throw Error('Invalid lookup or cues: ' + entry.id);
    }
    return { ...entry, term, english, signals, heading: heading.slice(2), en, zh, scope };
  });
  const pairs = new Map();
  for (const card of entries) {
    if (!pairs.has(card.term)) pairs.set(card.term, []);
    pairs.get(card.term).push(card);
  }
  if (!entries.length || new Set(entries.map(c => c.id)).size !== entries.length) throw Error('Missing or repeated ID');
  for (const [term, pair] of pairs) {
    if (pair.length !== 2 || pair[0].english === pair[1].english) throw Error('Need two senses of ' + term);
    for (const other of pairs.keys()) {
      if (other === term) continue;
      if (other.includes(term) || term.includes(other)) throw Error('Nested terms: ' + term);
    }
  }
  return { entries, pairs, pin: index.pin };
}

const separate = /[^，,。！？!?；;：:\r\n\u2028\u2029]+/gu;
const caution = /不|没|未必|并非|别把|不是|好像|可能|似乎|难道|或许|是否|到底|是不是|莫非|也许|据说|听说|「|」|“|”|"|『|』/u;

export function inspectText(pack, text) {
  if (typeof text !== 'string' || text.length > 12000 || /[\u0000\uD800-\uDFFF]/u.test(text)) {
    throw Error('Use plain text up to 12,000 UTF-16 units. 请使用 12,000 字符以内的纯文本。');
  }
  const items = [];
  let lineNo = 1;
  let from = 0;
  for (const segment of text.matchAll(separate)) {
    const clause = segment[0];
    const base = segment.index;
    lineNo += (text.slice(from, base).match(/\r\n|[\r\n\u2028\u2029]/gu) ?? []).length;
    from = base + clause.length;
    const question = /[?？]/u.test(text[from] ?? '');
    for (const [term, pair] of pack.pairs) {
      const first = clause.indexOf(term);
      if (first < 0) continue;
      const multiple = clause.indexOf(term, first + 1) >= 0;
      const candidates = pair.map(card => ({
        id: card.id, signals: card.signals.filter(cue => clause.includes(cue)),
      }));
      const supported = candidates.filter(c => c.signals.length > 0);
      const why = multiple ? 'repeated' : question || caution.test(clause) ? 'caution'
        : supported.length === 2 ? 'conflict' : supported.length === 0 ? 'absent' : 'one';
      for (let at = first; at !== -1; at = clause.indexOf(term, at + term.length)) {
        if (items.length >= 250 || clause.length > 600) {
          throw Error('Split the passage into shorter clauses or fewer than 251 matches. 请分段处理长文本。');
        }
        items.push({ line: lineNo, term, start: base + at, end: base + at + term.length,
          clauseStart: base, clause, why, suggestion: why === 'one' ? supported[0].id : null, candidates });
      }
    }
  }
  items.sort((a, b) => a.start - b.start);
  if (items.some((o, i) => i && o.start < items[i - 1].end)) throw Error('Overlapping vocabulary');
  return items;
}

function reference(c) {
  const { id, term, english, query, source, sourceSha256, objectId, receiptId, planRoot,
    resultRoot, bundle, citation, verification } = c;
  return { id, term, english, query, source, sourceSha256, objectId, receiptId,
    planRoot, resultRoot, bundle, citation, verification };
}

export function exportLedger(pack, text, edits = []) {
  const items = inspectText(pack, text);
  if (!Array.isArray(edits) || edits.length > items.length) throw Error('Unexpected decisions');
  const rows = items.map((item, i) => {
    const edit = edits[i] ?? { decision: 'pending', note: '' };
    const { decision, note } = edit;
    if (!['pending', 'ask', ...item.candidates.map(c => c.id)].includes(decision)) throw Error('Unexpected choice');
    if (typeof note !== 'string' || note.length > 400 || /[\u0000\uD800-\uDFFF]/u.test(note)) throw Error('Invalid note');
    if (decision !== 'pending' && decision !== 'ask' && decision !== item.suggestion && !note.trim()) {
      throw Error('Explain an override before saving. 请给另选的译法写下理由。');
    }
    const selected = pack.entries.find(c => c.id === decision);
    return { ...item, decision, note, english: selected?.english ?? null, receiptId: selected?.receiptId ?? null };
  });
  const used = new Set(rows.flatMap(row => row.candidates.map(c => c.id)));
  return {
    format: 'two-readings/1', offsets: 'UTF-16 [start,end)', pin: pack.pin,
    text, references: pack.entries.filter(c => used.has(c.id)).map(reference), rows,
  };
}

// Reconstruct every computed field and lookup. Notes and valid editorial choices
// are inherently editable, so this checks consistency only, never authorship.
export function checkLedger(pack, data) {
  if (!data || !Array.isArray(data.rows) || data.rows.length > 250) throw Error('Invalid handoff');
  const rebuilt = exportLedger(pack, data.text, data.rows.map(r => ({ decision: r.decision, note: r.note })));
  if (!same(rebuilt, data)) throw Error('Passage, evidence or decisions do not match. 文本、依据或决定不一致。');
  return rebuilt;
}
function same(a, b) {
  if (a === b) return true;
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object' ||
      Array.isArray(a) !== Array.isArray(b) || Object.keys(a).length !== Object.keys(b).length) return false;
  return Object.keys(a).every(key => Object.hasOwn(b, key) && same(a[key], b[key]));
}

export const opening = '小满那天，雨落在南街。\n巷口挂着南街照相馆的招牌。\n小满从柜台后探出头，叫我进来。\n暗房的红灯还亮着。\n路口的红灯变成了绿灯。\n她望着墙上那台旧相机。\n我把随身带来的旧相机递给师傅。\n窗外的红灯灭了。\n到了明年小满，我们再见。';
export const uncertain = '暗房的红灯映在斑马线上。\n小满。\n墙上挂着的旧相机是我自己的。\n那天小满朝小满招手。\n我没去过南街照相馆。\n这是南街的路名吗？\n她在柜台边招呼小满。';

