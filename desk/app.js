const byId = id => document.getElementById(id);
const { index, archived } = JSON.parse(byId('data').textContent);
const pack = terminology(index);
const cardById = new Map(pack.entries.map(c => [c.id, c]));
const labels = {
  brand: ['Chinese to English · Continuity desk', '中文英译 · 译名核对台'],
  help: ['Guide', '指南'], save: ['Save review', '保存核对单'], close: ['Close', '关闭'],
  eyebrow: ['Rain on South Street   /   First cut', '南街雨   /   初剪版'],
  title: ['A season, or a name?', '是节气，还是人名？'],
  sub: ['Read the scene. Compare both source cards. Choose a term for this occurrence.', '同一个词有两种译法。把这一处的上下文和两张词条卡放在一起，逐处决定。'],
  context: ['In context', '查看上下文'],
  edit: ['Change text', '更换文本'], load: ['Open review', '打开核对单'],
  passage: ['Occurrences', '逐处核对'], review: ['Compare readings', '对照译法'],
  legend: ['Each row is one occurrence. The same word can take different readings, even on one line.', '每行对应一处用词。同一行出现两次，也可以各选一种译法。'],
  footer: ['Local only · No autosave · Receipts document retrieval. You decide the reading.', '仅在本机处理 · 请主动保存 · 回执记录检索过程，译法由你决定。'],
  all: ['All', '全部'], pending: ['Unreviewed', '待核对'], difficult: ['No suggestion', '无建议'],
  chosen: ['Chosen', '已选'], ask: ['Ask editor', '问编辑'], asked: ['Flagged', '已提问'],
  undo: ['Clear choice', '清除决定'], choose: ['Choose', '选用'], saved: ['Selected', '已选用'],
  clue: ['Matched', '匹配线索'], noClue: ['No matching cue', '没有直接线索'],
  suggested: ['Suggested', '建议'], view: ['Card & receipt', '词条与回执'],
  why: ['Add a note · required for an override', '写下备注，另选译法时须说明理由'],
  one: ['Only one card has a matching cue in this clause. Check the context before choosing.', '这部分原文只命中一张卡的线索。请结合上下文判断。'],
  absent: ['Neither reading has a cue here. Ask for context.', '这里没有足够线索。请补充上下文。'],
  conflict: ['Both cards have evidence here. Leave a question or explain your choice.', '两张卡都命中了线索。请向编辑确认，或注明选择依据。'],
  caution: ['A question, quotation, negative or uncertainty marker needs a closer look.', '疑问、引用、否定或不确定的说法需要再核对。'],
  repeated: ['The term repeats in this clause. Decide each occurrence separately.', '这部分原文里同一词出现多次。请逐处确认。'],
  empty: ['No matches in this view.', '这一栏没有匹配项。'], more: ['Show all', '查看全部'],
  none: ['No paired terms found. Try one of the passages or include a word from this edition.', '没有找到词表里的词。可试用示例或加入本版词表中的词。'],
  start: ['Read passage', '开始核对'], sample: ['Opening', '片头'], traps: ['Ambiguous scenes', '歧义场景'],
  back: ['Previous occurrence', '上一处'], forth: ['Next occurrence', '下一处'], line: ['Line', '行号'],
  changed: ['Replace this review? Unsaved decisions will be lost.', '要覆盖当前核对单吗？未保存的选择和备注会丢失。'],
  reason: ['Add a reason to choose a different or unsupported reading.', '另选译法或依据不足时，请先填写选择理由。'],
  added: ['Review saved as JSON. Reopen it here to continue.', '已生成 JSON 核对单，可在本页重新打开。'],
  invalid: ['Cannot open this file. Check the JSON, edition and decisions.', '无法打开。请核对文件格式、词表版本与决定。'],
  plain: ['Use plain text for this story. Nothing is sent to a server. Split long scenes into clauses.', '请粘贴这部片子的纯文本。内容不会发送到服务器，长场景请用标点断开。'],
  download: ['Download JSON', '下载 JSON'], downloadText: ['Download plain text', '下载 TXT'],
  include: ['The file includes the whole passage and your notes. Share it only with your editor. JSON can be reopened. Plain text is a reading copy.', '文件含全部原文和备注，请仅与有权审阅的人分享。JSON 可继续编辑，TXT 便于阅读。'],
  evidence: ['Archived evidence', '归档依据'],
  receipt: ['Knolo checked the lookup when this page was built. This offline page displays saved output. Re-run npm run replay in the project to verify it independently.', '构建时已用 Knolo 核对查询。离线页面只展示保存的输出。在项目中运行 npm run replay 可独立复核。'],
  location: ['Offsets', '位置'], lookup: ['Lookup', '查询'], intro: ['How to review a passage', '怎样核对一段原文'],
  first: ['Select a row. Only the highlighted occurrence is in scope. The word 小满 occurs as both a date and a person in the opening.', '选一行，只处理高亮的那一处。片头里“小满”既是日期，又是人名。'],
  second: ['Open either card to read the entire brief, its search term and the recorded CLI output. A single cue can suggest a reading. Repetition, conflicting clues and some uncertainty markers suppress suggestions.', '打开任意卡片查看原文、检索词和命令行输出。只有一方命中时才建议译法。重复、冲突和部分不确定措辞会使程序暂缓建议。'],
  third: ['Choose, flag or leave pending. Save JSON to keep working later. Nothing changes the source. Local rules can miss negation, names and cues across punctuation, so check every choice.', '选译法、向编辑提问或暂时留空，保存 JSON 以便继续。原文不会改变。规则可能漏判否定、人名和标点另一侧的线索，请逐处核对。'],
  selected: ['decided', '已处理'], original: ['Full source', '完整原文'], note: ['Editor note', '编辑备注'],
};
let zh = location.hash === '#zh' || (location.hash !== '#en' && navigator.language.startsWith('zh'));
const t = key => labels[key][zh ? 1 : 0];
function node(tag, value = '', cls = '') {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (value) n.textContent = value;
  return n;
}
function button(text, fn, cls) {
  const b = node('button', text, cls);
  b.onclick = fn;
  return b;
}
function box(tag, cls, ...children) {
  const n = node(tag, '', cls);
  n.append(...children);
  return n;
}
let text, items, edits, current, filter, dirty, timer;
const emptyEdit = () => ({ decision: 'pending', note: '' });
function openText(next, rows) {
  const parsed = inspectText(pack, next);
  if (dirty && !window.confirm(t('changed'))) return false;
  text = next;
  items = parsed;
  edits = items.map((_, i) => rows ? { decision: rows[i].decision, note: rows[i].note } : emptyEdit());
  current = items.length ? 0 : -1;
  filter = 'all';
  dirty = false;
  draw();
  return true;
}
function toast(message) {
  const n = byId('toast');
  n.textContent = message;
  n.hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => { n.hidden = true; }, 4100);
}
function pop(title, ...children) {
  byId('modal-title').textContent = title;
  byId('inside').replaceChildren(...children);
  if (!byId('modal').open) byId('modal').showModal();
  byId('modal').scrollTop = 0;
}
const closeBox = () => byId('modal').close();
const selected = i => edits[i].decision !== 'pending';
function subset(mode) {
  return items.map((_, i) => i).filter(i =>
    mode === 'all' || (mode === 'pending' ? !selected(i) : !items[i].suggestion));
}
function marked(i) {
  const { term, start, clauseStart, clause } = items[i];
  const p = start - clauseStart;
  return [clause.slice(0,p), node('mark',term), clause.slice(p + term.length)];
}
function badge(i) {
  const row = items[i], {decision} = edits[i];
  if (decision === 'ask') return node('span',t('asked'),'chip gold');
  if (decision !== 'pending') return node('span','✓ ' + cardById.get(decision).english, 'chip solid');
  if (!row.suggestion) return node('span', t('difficult'), 'chip gold');
  return node('span',cardById.get(row.suggestion).english, 'chip');
}
function chooseRow(i, focus = false) {
  current = i;
  draw();
  if (focus && window.matchMedia('(max-width:780px)').matches) {
    byId('right').scrollIntoView({ block:'start' });
    byId('right').focus({preventScroll:true});
  }
}
function draw() {
  clearTimeout(timer);
  byId('toast').hidden = true;
  document.documentElement.lang = zh ? 'zh-CN' : 'en';
  document.querySelectorAll('[data-t]').forEach(el => { el.textContent = t(el.dataset.t); });
  byId('language').textContent = zh ? 'English' : '中文';
  byId('loaded').textContent = zh
    ? '中英词条 ' + pack.entries.length + ' 张 · ' + pack.pairs.size + ' 组同词异义 · 本机核对'
    : pack.entries.length + ' bilingual cards  ·  ' + pack.pairs.size + ' pairs  ·  Local review';
  byId('pin').textContent = 'Knolo · ' + index.pin.sha256.slice(0,12) + ' ↗';
  for (const id of ['back','forth','close']) byId(id).setAttribute('aria-label',t(id));
  const done = edits.filter(e => e.decision !== 'pending').length;
  byId('meter').max = Math.max(1,items.length);
  byId('meter').value = done;
  byId('meter').setAttribute('aria-label',t('selected'));
  byId('count').textContent = done + '/' + items.length + ' ' + t('selected');
  const ids = subset(filter);
  if (!ids.includes(current)) current = ids[0] ?? -1;
  const k = ids.indexOf(current);
  byId('filter').replaceChildren(...['all','pending','difficult'].map(key => {
    const b = button(t(key) + ' ' + subset(key).length, () => { filter = key; draw(); });
    b.setAttribute('aria-pressed',String(key === filter));
    return b;
  }));
  const list = byId('lines');
  const active = list.scrollTop;
  const nodes = ids.map(i => {
    const b = button('', () => chooseRow(i,true), 'line');
    b.setAttribute('aria-current',String(current === i));
    b.append(node('span',String(i+1).padStart(2, '0'),'num'),box('span','lineVal',...marked(i)),badge(i));
    return b;
  });
  list.replaceChildren(...nodes);
  list.scrollTop = active;
  if (k >= 0) {
    const focused = nodes[k].getBoundingClientRect(), area = list.getBoundingClientRect();
    if (focused.top < area.top) list.scrollTop += focused.top - area.top - 7;
    if (focused.bottom > area.bottom) list.scrollTop += focused.bottom - area.bottom + 7;
  }
  byId('at').textContent = (k + 1) + ' / ' + ids.length;
  byId('back').disabled = k <= 0;
  byId('forth').disabled = k < 0 || k === ids.length - 1;
  byId('back').onclick = () => chooseRow(ids[k-1]);
  byId('forth').onclick = () => chooseRow(ids[k+1]);
  if (current >= 0) renderReview();
  else {
    list.append(node('p',t('empty'),'empty'));
    byId('body').replaceChildren(box('div','empty',node('p',items.length ? t('empty') : t('none')),
      button(items.length ? t('more') : t('edit'), () => { if (!items.length) editText(); else {filter='all';draw();} }, 'outlined')));
  }
}
function decide(id) {
  const row = items[current], edit = edits[current];
  if (id !== 'ask' && id !== 'pending' && id !== row.suggestion && !edit.note.trim()) {
    toast(t('reason'));
    byId('reason').focus();
    return;
  }
  edit.decision = id;
  dirty = true;
  if (filter === 'pending' && selected(current)) current = subset(filter).find(i => i > current) ?? -1;
  draw();
}
function renderReview() {
  const row = items[current], edit = edits[current];
  const surrounding = button(t('context') + ' ↗', () => {
    const passage = box('pre','scene',text.slice(0,row.start),node('mark',row.term),text.slice(row.end));
    pop(t('context'),passage);
    passage.querySelector('mark').scrollIntoView({block:'center'});
  },'nearby');
  const context = box('div','context',
    box('div','row',node('div',t('line') + ' ' + row.line + '   /   ' + t('location') + ' ' + row.start + '–' + row.end,'crumb'),surrounding),
    box('blockquote','',...marked(current)),
    node('p',t(row.why),row.suggestion ? '' : 'warning'));
  const cards = row.candidates.map(({id,signals}, k) => {
    const card = cardById.get(id);
    const chosen = edit.decision === id;
    const suggested = row.suggestion === id;
    const head = box('div','cardTitle',node('span',String.fromCharCode(65+k) + '  /  ' + card.query,'crumb'));
    if (suggested) head.append(node('span',t('suggested'),'chip'));
    const action = button((chosen ? '✓ ' + t('saved') : t('choose')) + ' · ' + card.english,
      () => decide(id),'choice ' + (chosen || (suggested && !selected(current)) ? 'ink' : 'outlined'));
    action.setAttribute('aria-pressed',String(chosen));
    const see = button(t('view') + ' ↗',() => showProof(card),'trace');
    see.setAttribute('aria-label',t('view') + ' · ' + card.english);
    return box('article','card' + (suggested ? ' suggest' : '') + (chosen ? ' chosen' : ''),
      head,node('h3',card.english),node('p', zh ? card.zh : card.en),
      node('div',signals.length ? t('clue') + ' · ' + signals.join(' / ') : t('noClue'),signals.length ? 'clue' : 'clue quiet'),
      action, see);
  });
  const reason = node('input','','note');
  reason.id = 'reason';
  reason.maxLength = 400;
  reason.value = edit.note;
  reason.placeholder = t('why');
  reason.setAttribute('aria-label',t('note'));
  reason.oninput = () => {
    dirty = true;
    edit.note = reason.value;
  };
  reason.addEventListener('change', () => {
    if (edit.decision !== 'pending' && edit.decision !== 'ask' && edit.decision !== row.suggestion && !edit.note.trim()) {
      toast(t('reason'));
    }
  });
  const ask = button(t('ask'),() => decide('ask'),'ask');
  ask.setAttribute('aria-pressed',String(edit.decision === 'ask'));
  const reset = button(t('undo'),() => decide('pending'));
  reset.disabled = !selected(current);
  const status = cardById.get(edit.decision)?.english ?? (edit.decision === 'ask' ? t('asked') : t('pending'));
  byId('body').replaceChildren(context,box('div','cards',...cards),reason,
    box('div','row resetRow',node('span',status),reset,ask));
}
function folding(name, value, opened=false) {
  const block = box('details','',node('summary',name),node('pre',value));
  block.open = opened;
  return block;
}
function showProof(card) {
  const raw = archived.find(entry => entry.id === card.id);
  pop(card.term + '  /  ' + card.english,
    node('p',t('receipt')),node('pre',card.query + ' → ' + card.receiptId + '\n' + card.source),
    folding('knolo receipt verify',raw.verify,true),
    folding('knolo receipt cite',raw.cite),
    folding(t('original'),card.excerpt),
    folding('Knolo · ' + t('evidence'),JSON.stringify(reference(card),null,2)));
}
function editText() {
  const value = node('textarea');
  value.value = text;
  value.setAttribute('aria-label',t('passage'));
  value.spellcheck = false;
  const alert = node('p');
  alert.setAttribute('role','alert');
  const start = button(t('start'),() => {
    try {
      if (!value.value.trim()) throw Error(t('plain'));
      if (openText(value.value)) closeBox();
    } catch (err) { alert.textContent = err.message; }
  }, 'ink');
  pop(t('edit'), node('p',t('plain')),node('pre',[...pack.pairs.keys()].join('   /   ')),value,
    box('div','row',box('div','actions',
      button(t('sample'),() => { value.value = opening; },'outlined'),
      button(t('traps'),() => { value.value = uncertain; },'outlined')),start),alert);
}
function outputText(ledger) {
  const lines = ['Two Readings · 南街译注', 'sha256 ' + ledger.pin.sha256, ledger.pin.stateRoot,
    t('receipt'), '', t('original'),ledger.text,''];
  for (const [i,r] of ledger.rows.entries()) {
    const tag = r.english ?? (r.decision === 'ask' ? t('asked') : t('pending'));
    lines.push((i+1) + '. ' + t('line') + ' ' + r.line + ' [' + r.start + ',' + r.end + ')   ' + r.term + ' → ' + tag,
      r.clause, t(r.why));
    for (const {id,signals} of r.candidates) {
      const c = cardById.get(id);
      lines.push((r.decision === id ? '✓ ' : '· ') + c.english + '  /  ' + c.query + '  /  ' +
        (signals.join(' · ') || t('noClue')) + '  /  ' + c.receiptId);
    }
    if (r.note.trim()) lines.push(t('note') + ' — ' + r.note);
    lines.push('');
  }
  return lines.join('\n');
}
function download(content, ext) {
  const a = node('a');
  const url = URL.createObjectURL(new Blob([content],{type:ext==='json'?'application/json':'text/plain;charset=utf-8'}));
  a.href = url;
  a.download = 'two-readings.' + ext;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url),30000);
  closeBox();
  if (ext === 'json') { dirty = false; toast(t('added')); }
}
byId('save').onclick = () => {
  const bad = items.findIndex((r,i) => selected(i) && edits[i].decision !== 'ask' &&
    edits[i].decision !== r.suggestion && !edits[i].note.trim());
  if (bad >= 0) {
    filter = 'all';
    chooseRow(bad,true);
    byId('reason').focus();
    toast(t('reason'));
    return;
  }
  try {
    const data = exportLedger(pack,text,edits);
    pop(t('save'),node('p',t('include')),
      box('div','row',button(t('downloadText'),() => download(outputText(data),'txt'),'outlined'),
        button(t('download'),() => download(JSON.stringify(data,null,2)+'\n','json'),'ink')));
  } catch (err) { toast(err.message); }
};
byId('load').onclick = () => byId('pick').click();
byId('pick').onchange = async e => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    if (file.size > 4_000_000) throw Error('File too large');
    const decoded = new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
    const handoff = checkLedger(pack, JSON.parse(decoded));
    openText(handoff.text,handoff.rows);
  } catch { toast(t('invalid')); }
};
byId('help').onclick = () => pop(t('intro'),...['first','second','third','receipt'].map(k => node('p',t(k))),
  node('pre','npm ci --ignore-scripts\nnpm run replay\nnode desk/proof.mjs check two-readings.json'));
byId('pin').onclick = () => pop(t('evidence'),node('p',t('receipt')),node('pre',JSON.stringify(pack.pin,null,2)),
  ...pack.entries.map(c => button(c.term + '   /   ' + c.english + '    ↗',() => showProof(c),'outlined')));
byId('edit').onclick = editText;
byId('close').onclick = closeBox;
byId('language').onclick = () => { zh = !zh; draw(); };
window.addEventListener('beforeunload', e => { if (dirty) { e.preventDefault(); e.returnValue = true; } });
openText(opening);

