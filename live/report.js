'use strict';
const el = (id) => document.getElementById(id);
const data = JSON.parse(el('data').textContent);
const esc = (s) =>
  String(s).replace(/[&<>"]/g, (x) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[x]);
let en = !navigator.language.toLowerCase().startsWith('zh'),
  at = '19',
  filter = 'all',
  shown = [];
if (location.hash === '#zh') en = false;
if (location.hash === '#en') en = true;
const t = (zh, eng) => (en ? eng : zh);
const title = (id, zh, eng) => (el(id).textContent = t(zh, eng));
const kind = (r) => (r.routedKey === null ? 'review' : r.routedKey === r.reference ? 'ok' : 'err');
const label = (key) =>
  ({
    calendar: '节气',
    shopkeeper: '人名',
    crosswalk: '交通信号灯',
    safelight: '暗房安全灯',
    storefront: '照相馆商号',
    itinerary: '街道名',
    heirloom: '家中陈列的旧相机',
    rangefinder: '客人带来的相机',
  })[key];
const gloss = [
  'Xiaoman waves by the counter and gestures for me to sit.',
  'The red light at the zebra crossing stops the line of cars.',
  'I am looking for Nanjie. A street or a studio?',
  'We put back the old camera that Father left us.',
  'The five characters on the old Nanjie Photo Studio sign are flaking away.',
  'The glow of the safelight falls on photographic paper in the darkroom.',
  'Who took the old camera?',
  'Every Grain Buds, Grandpa photographed the pomegranate tree by the door.',
  'The driver said the bookshop would come into view once we turned onto South Street.',
  'That old camera in your hand is the one I brought.',
  'I still remember Xiaoman. A date or a person?',
  'The students waited for the red light to change before crossing to the school gate.',
  'The bus headed north along South Street.',
  'Xiaoman handed Mother the keys, put on a schoolbag and ran off.',
  'I glanced at the old camera on the wall.',
  'The red light came on again.',
  'The safelight shone through a fine mist above the developing tray.',
  'Nanjie is busy today. A shop or the street?',
  'Next year, it’s Xiaoman’s turn to cover my night shift.',
  'The old camera on the wall belonged to Grandpa.',
  'It happened to be Grain Buds. The rice had only just put out ears.',
  'I put a new strap on his old camera.',
  'On the new receipts the studio’s name has changed from Nanjie to Rain Lane.',
  'The children waited for the red light to go off before crossing the road.',
  'The postcard had just two characters on it, 小满.',
  'We met under the stone bridge at the end of South Street.',
  'I handed my old camera to the technician as soon as I came in.',
  'I can still see that red light.',
  'Only the two characters 南街 remain on the shop sign at the intersection. The owner plans to fix it tomorrow.',
  'That old camera in the window was left by Father.',
  'Under the safelight, the technician lifted a negative from the chemicals.',
  'Xiaoman took off the apron and sat by the counter counting change.',
];
const hold = () => t('交给译者', 'Review');
const display = (x) => (x === 'HOLD' ? hold() : x === 'INVALID' ? t('无有效答案', 'Unusable') : x);
const pairName = (r, k) => (k === null ? hold() : r.pair.find((c) => c.query === k).english);
const line = (tag, x) => '<div class="line"><span>' + esc(tag) + '</span><b>' + esc(x) + '</b></div>';
function details(r) {
  const z = r.tool;
  if (!z)
    return r.literal === null && r.signals.every((x) => !x.words.length)
      ? t(
          '句中没有出现两张卡列举的线索。程序没有调用模型查词，译者仍可结合画面判断。',
          'Neither card has a literal clue here. The routing step skips the model. A human can still interpret the scene.',
        )
      : t(
          '两张卡都有线索。程序没有指定查询，留给译者判断。',
          'Both cards have clues. The router withheld the query and left the choice open.',
        );
  if (r.number === '19')
    return t(
      '“明年”触发了节气卡。值夜班的是人。模型准确抄出了节气卡上的英文，检索凭据也有效，但这句台词选错了词义。',
      '“Next year” triggers the seasonal card. A person covers the shift. The receipt verifies the lookup and the model copies it exactly. The selected meaning is still wrong.',
    );
  if (r.number === '21')
    return t(
      '检索到了节气卡，但模型在译名外多加了括号和引号。严格按原样比对，这一句必须退回。',
      'The lookup returned the seasonal card. The answer includes extra braces and quotation marks, so exact matching withholds it.',
    );
  return t(
    '一张卡有字面线索。程序指定查询，模型通过工具读取该卡并抄出译名。译者仍需判断句意。',
    'One card has a literal clue. The router chose its query and the model read and copied the entry through the tool. The editor still checks the meaning.',
  );
}
function expandAgent(a) {
  if (!a) return t('本组未运行。', 'Not run for this cue.');
  const calls = a.requested.map(
    (q) => (q.query || q.name) + ' · ' + (q.accepted ? t('获准', 'allowed') : t('拒绝', 'denied')),
  );
  return (
    '<p>' +
    esc(calls.join('　→　') || t('没有查询请求', 'No request')) +
    '</p><code>' +
    esc(a.receipt || t('无已完成检索记录', 'No completed lookup')) +
    '</code><p>' +
    t('最终文本　', 'Final text　') +
    '<code>' +
    esc(a.answer ?? '∅') +
    '</code></p>'
  );
}
function show() {
  const r = shown.find((x) => x.number === at);
  if (!r) return;
  const k = kind(r),
    flag = k === 'ok' ? t('与参考一致', 'Match') : k === 'err' ? t('词义错误', 'Wrong sense') : hold();
  const q = r.scene.indexOf(r.word);
  el('cueid').textContent = t('场景 ', 'Cue ') + r.number + '　/　' + r.word;
  const cards = r.pair
    .map((c, i) => {
      const signals = c.signals
        .map(
          (s) =>
            '<span class="tag ' +
            (r.signals[i].words.includes(s) ? 'hit' : '') +
            '">' +
            esc(s) +
            '</span>',
        )
        .join('');
      return (
        '<div class="card ' +
        (c.query === r.literal ? 'active' : '') +
        '"><h3>' +
        esc(c.english) +
        '</h3><small>' +
        esc(t(label(c.query), c.label)) +
        '</small><div>' +
        signals +
        '</div></div>'
      );
    })
    .join('');
  const filters = {
    order: t('顺序影响答案', 'Order changed answer'),
    agreed: t('同意', 'Agree'),
    abstain: t('都选不确定', 'Both abstained'),
    invalid: t('至少一次无有效答案', 'At least one unusable answer'),
    candidate: t('可供复核', 'Candidate'),
    conflict: t('线索冲突', 'Conflicting clues'),
    'no-clue': t('无字面线索', 'No literal clue'),
    mismatch: t('与线索不合', 'Clue mismatch'),
  };
  const result =
    '<div class="choice ' +
    (k === 'ok' ? 'right' : k === 'err' ? 'wrong' : '') +
    '"><div><small>' +
    t('指定查词后的建议', 'Routed proposal') +
    '</small><b class="' +
    (k === 'err' ? 'bad' : '') +
    '">' +
    esc(pairName(r, r.routedKey)) +
    '</b></div><div><small>' +
    t('预设参考译名', 'Reference') +
    '</small><b>' +
    esc(display(r.expected)) +
    '</b></div><span class="chip ' +
    (k === 'err' ? 'bad' : '') +
    '">' +
    flag +
    '</span></div>';
  const refs = r.pair
    .map((c) => '<p>' + esc(c.english + ' · ' + c.query) + '</p><code>' + esc(c.receipt) + '</code>')
    .join('');
  el('case').innerHTML =
    '<h2 class="quote" lang="zh-CN">' +
    esc(r.scene.slice(0, q)) +
    '<mark>' +
    esc(r.word) +
    '</mark>' +
    esc(r.scene.slice(q + r.word.length)) +
    '</h2><p class="gloss" lang="en">' +
    esc(gloss[Number(r.number) - 1]) +
    '</p>' +
    result +
    '<p class="hint">' +
    details(r) +
    '</p><div class="pair">' +
    cards +
    '</div><div class="info">' +
    line(
      t('指定的查询词', 'Routed query'),
      r.literal || t('条件不满足，未调用', 'Skipped before model call'),
    ) +
    line(t('模型实际返回', 'Tool path answer'), r.tool ? (r.tool.answer ?? '∅') : '—') +
    line(t('两张卡正序 / 倒序', 'Two cards, A/B · B/A'), r.runs.map(display).join('　/　')) +
    line(t('双向再核对线索', 'Agreement + clue'), display(r.answer) + ' · ' + filters[r.outcome]) +
    '</div><details id="proof"><summary>' +
    t('查看检索凭据和原始回答', 'Inspect receipts and raw answers') +
    '</summary><strong>' +
    t('指定一张卡查词', 'Routed tool call') +
    '</strong>' +
    expandAgent(r.tool) +
    '<strong>' +
    t('让模型自己选工具参数（仅前 16 句）', 'Free selection of query (first 16 only)') +
    '</strong>' +
    expandAgent(r.agent) +
    '<strong>' +
    t('两张已核验的卡，正序及倒序', 'Verified cards in both orders') +
    '</strong>' +
    refs +
    '<p>' +
    t('两次回答，以 JSON 字符串显示', 'Responses as JSON strings') +
    '</p><code>' +
    esc(JSON.stringify(r.raw)) +
    '</code><p>' +
    t(
      '空字符串表示本次输出达到长度上限。两次调用共享同一套词卡，未重新检索。',
      'Empty strings here reached the generation limit. These calls reuse the two archived cards without a new search.',
    ) +
    '</p>' +
    '<strong>' +
    t('固定词库 · SHA-256', 'Pinned glossary · SHA-256') +
    '</strong><code>' +
    esc(data.pin.sha256) +
    '</code></details>';
  el('list')
    .querySelectorAll('button')
    .forEach((x) => x.setAttribute('aria-current', String(x.dataset.no === at)));
  const active = el('list').querySelector('[aria-current=true]'),
    box = el('list');
  if (active) {
    const a = active.getBoundingClientRect(),
      b = box.getBoundingClientRect();
    if (a.bottom > b.bottom || a.top < b.top) box.scrollTop += (a.top + a.bottom - b.top - b.bottom) / 2;
    if (a.left < b.left || a.right > b.right) box.scrollLeft += (a.left + a.right - b.left - b.right) / 2;
  }
}
function renderList() {
  shown = data.rows.filter(
    (r) =>
      filter === 'all' || kind(r) === filter || r.word === filter || (filter === 'open' && !r.reference),
  );
  if (!shown.some((r) => r.number === at)) at = shown[0].number;
  el('count').textContent = shown.length + ' / ' + data.rows.length;
  el('list').innerHTML = shown
    .map(
      (r) =>
        '<button data-no="' +
        r.number +
        '" title="' +
        esc(r.scene) +
        '"><span class="no">' +
        r.number +
        '</span><span>' +
        esc(r.scene) +
        '</span><i class="' +
        kind(r) +
        '"></i></button>',
    )
    .join('');
  show();
}
function render() {
  document.documentElement.lang = en ? 'en' : 'zh-CN';
  title('name', '南街译注 · 实测', 'Two Readings');
  title('print', '打印此例', 'Print case');
  title('lang', 'English', '中文');
  title('issue', '本地模型实验　/　32 句虚构台词', 'Local field test　/　32 fictional cues');
  title('headline', '谁在值夜班？', 'Who covers the night shift?');
  title(
    'sub',
    '一句话里只要一张词卡命中关键词，就让模型查那张卡。17 次检索都能核验，其中一次却把人名译成了节气。看第 19 句就知道为什么。',
    'When only one card has a literal clue, the model is asked to look it up. All 17 searches verify. One still turns a person into a date. See cue 19.',
  );
  document.title = el('headline').textContent + ' · Two Readings';
  const s = data.scores.routed;
  el('stat').innerHTML = [
    [s.correct, t('建议正确', 'Correct')],
    [s.wrong, t('词义选错', 'Wrong')],
    [s.missed + s.held, t('未给建议', 'Withheld')],
  ]
    .map(
      ([n, k], i) =>
        '<div><b class="' + (i === 1 ? 'bad' : '') + '">' + n + '</b><small>' + k + '</small></div>',
    )
    .join('');
  title('listtitle', '全部台词', 'Cue list');
  el('filter').setAttribute('aria-label', t('筛选台词', 'Filter cues'));
  el('list').setAttribute('aria-label', t('选择台词', 'Select a cue'));
  el('prev').setAttribute('aria-label', t('上一句', 'Previous cue'));
  el('next').setAttribute('aria-label', t('下一句', 'Next cue'));
  el('filter').innerHTML = [
    ['all', t('全部结果', 'All outcomes')],
    ['err', t('建议错误', 'Wrong')],
    ['review', t('未给建议', 'Withheld')],
    ['ok', t('建议正确', 'Correct')],
    ['open', t('参考不确定', 'Ambiguous')],
    ...[...new Set(data.rows.map((r) => r.word))].map((x) => [x, x]),
  ]
    .map(([k, v]) => '<option value="' + k + '">' + v + '</option>')
    .join('');
  el('filter').value = filter;
  title('scorecap', '方法对照　/　同一批 32 句', 'Comparison　/　Same 32 cues');
  title('scoretitle', '如果把最后决定交给不同方法', 'What changes with the decision rule?');
  const labels = {
    literal: t('只按关键词', 'Literal clues alone'),
    first: t('两张卡 · 只看正序', 'Two cards · first order'),
    agreed: t('正序和倒序一致才建议', 'Two cards · require agreement'),
    proposal: t('两次一致且有唯一线索', 'Agreement + unique clue'),
    routed: t('唯一线索指定查词，再核对原文', 'Route on clue + exact tool answer'),
  };
  const heads = t(
    ['方法', '建议正确', '建议错误', '漏掉明确答案', '正确保留疑问'],
    ['Method', 'Right', 'Wrong', 'Missed', 'Correct hold'],
  );
  el('score').innerHTML =
    '<table><thead><tr>' +
    heads.map((x) => '<th scope="col">' + x + '</th>').join('') +
    '</tr></thead><tbody>' +
    Object.entries(labels)
      .map(([k, v]) => {
        const score = data.scores[k];
        return (
          '<tr><td>' +
          v +
          '</td>' +
          ['correct', 'wrong', 'missed', 'held']
            .map(
              (x) => '<td class="' + (x === 'wrong' && score[x] ? 'bad' : '') + '">' + score[x] + '</td>',
            )
            .join('') +
          '</tr>'
        );
      })
      .join('') +
    '</tbody></table>';
  el('method').innerHTML = [
    t(
      '24 句有明确参考译法，另 8 句信息不足。每行四类互斥，合计 32 句。最后一行有 15 句在调用模型前就被分流，另 1 句返回的格式不符。以上均未自动改动字幕。',
      '24 cues have a specified reading and 8 are open. Each row sums to 32. In the last row the router skips 15 cues before inference. One more fails exact copying. No method automatically changes subtitles.',
    ),
    t(
      '第一轮只用前 16 句，让模型自选查询参数。13 句请求了第二次调用，触发停止。完成的 6 次检索都有凭据，最终没有一句同时满足参考答案和证据要求。随后增加 16 句，先比对两张现有词卡，再试指定查词。',
      'In the initial 16-cue agent run, 13 cases requested a second call and were stopped. Six completed lookups had receipts. No answer passed both reference and evidence checks. We then added 16 cues, compared two existing cards and tried routed lookup.',
    ),
    t(
      '两张卡交换顺序各问一次，共 64 次回答，其中 6 次达到长度上限。只在双方都选中同一词义时给出双向建议。第 16 和 28 句两次都选错，线索检查拦下了这两项。',
      'The paired trial used 64 completions, including six length stops. Agreement requires the same sense in both orders. For cues 16 and 28 both orders chose the same wrong sense. Requiring a literal clue caught both.',
    ),
    t(
      '本页显示已保存的运行记录。验证程序检查过 23 份新检索凭据和 8 张原词卡。凭据覆盖检索，不保证台词理解正确。试验按整句匹配，和校对台按分句提示的规则不同。结果只描述这些虚构样本。',
      'This offline report reads stored results. The verifier checked 23 new search receipts and eight original cards. A search receipt covers retrieval. Semantic accuracy requires a separate check. This experiment uses a whole cue, while the editor checks clauses. These results describe only this synthetic set.',
    ),
  ]
    .map((x) => '<p>' + x + '</p>')
    .join('');
  renderList();
}
el('filter').onchange = (e) => {
  filter = e.target.value;
  renderList();
};
el('list').onclick = (e) => {
  const b = e.target.closest('button');
  if (b) {
    at = b.dataset.no;
    show();
  }
};
function move(delta) {
  at = shown[(shown.findIndex((r) => r.number === at) + delta + shown.length) % shown.length].number;
  show();
}
el('prev').onclick = () => move(-1);
el('next').onclick = () => move(1);
el('lang').onclick = () => {
  en = !en;
  render();
};
el('print').onclick = () => window.print();
render();
