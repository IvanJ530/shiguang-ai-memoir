// 人生日记：页面、状态和操作
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const pad = n => String(n).padStart(2, '0');
const clock = s => Math.floor(s / 60) + ':' + pad(Math.floor(s % 60));
const paras = t => t.split(/\n+/).filter(p => p.trim()).map(p => `<p>${esc(p.trim())}</p>`).join('');

const ICONS = {
  home: '<path d="M3.5 11 12 4l8.5 7"/><path d="M5.5 9.5V20h4.7v-5.5h3.6V20h4.7V9.500"/>',
  book: '<path d="M12 6.500C10 4.900 7 4.600 3.500 4.800v13.400c3.500-.2 6.500.1 8.500 1.800 2-1.700 5-2 8.500-1.800V4.800C17 4.600 14 4.900 12 6.500zM12 6.500V20"/>',
  image: '<rect x="3.500" y="4.500" width="17" height="15" rx="2"/><circle cx="15.800" cy="9" r="1.300"/><path d="m4 17 5-5.500 4 4 2.500-2.200 4.800 4.200"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4.500 20c.6-4 3.500-6 7.500-6s6.900 2 7.500 6"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3M9 21h6"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11M4.500 6h.01M4.500 12h.01M4.500 18h.01"/>',
  play: '<path d="M7 4.500v15l12-7.500z"/>', check: '<path d="m5 12.500 4.500 4.500L19 7.500"/>', close: '<path d="m6 6 12 12M18 6 6 18"/>',
  back: '<path d="M20 12H4.500M11 5l-7 7 7 7"/>', next: '<path d="M4 12h15.500M13 5l7 7-7 7"/>', right: '<path d="m9 5 7 7-7 7"/>',
  up: '<path d="m6 15 6-6 6 6"/>', down: '<path d="m6 9 6 6 6-6"/>', plus: '<path d="M12 5v14M5 12h14"/>',
  swap: '<path d="M4 8.500h15l-3.500-3.500M20 15.500H5L8.500 19"/>', edit: '<path d="m4 20 1-4.500L16.500 4 20 7.500 8.500 19z"/>',
  feather: '<path d="M4 20 15 9M6 18c-1-6 4-13 14-14 0 9-5 14-11 14z"/>', sound: '<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4 4 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/>',
  save: '<path d="M12 4v11m-4.500-4 4.500 4.500 4.500-4.500M4.500 16.500V20h15v-3.500"/>', stop: '<rect x="5.500" y="5.500" width="13" height="13" rx="1.500"/>',
};
const icon = (n, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`;
const btn = (label, a, ic, cls = 'main', extra = '') => `<button type="button" class="b ${cls}" data-a="${esc(a)}" ${extra}>${ic ? icon(ic) : ''}<span>${esc(label)}</span></button>`;

// ---------- 状态 ----------
const KEY = 'life-diary-v1';
let S = { big: false, books: [], cur: null, sampleAdded: [], task: null, drafts: {}, form: null, sel: null, last: null, auto: true };
try { Object.assign(S, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch {}
let warned = false;
function save() {
  pushSoon();
  try { localStorage.setItem(KEY, JSON.stringify(S)); }
  catch { if (!warned) { warned = true; toast('浏览器没有空间保存了，关掉网页内容会丢。'); } }
}
// 书、草稿和样书新增的故事会存到本地后端；字号、正在填的表单只留在这台设备
const SHARED = ['books', 'sampleAdded', 'drafts', 'cur'];
let remote = { version: 0, sent: '' }, pushT, pushing = null;
const shared = () => Object.fromEntries(SHARED.map(k => [k, S[k]]));
function pushSoon() { if (api && remote.ready) { clearTimeout(pushT); pushT = setTimeout(push, 500); } }
function push() {
  return pushing ||= (async () => {
    try {
      for (let i = 0; i < 5; i++) {
        const now = JSON.stringify(shared());
        if (now === remote.sent) break;
        const r = await api.call('PUT', 'state', { version: remote.version, state: JSON.parse(now) });
        remote.version = r.version;
        if (r.conflict) mergeState(r.state); else { remote.sent = now; remote.warned = false; }
      }
    } catch (e) { if (!remote.warned) { remote.warned = true; toast(e.status === 401 ? '登录过期了，请刷新页面。' : '没能存到电脑上，先留在这台设备里。'); } }
  })().finally(() => { pushing = null; });
}
// 两台设备同时改过：按编号合在一起，谁的故事都不丢
function mergeState(o) {
  if (!o) return;
  const union = (a, b) => [...a.map(x => b.find(y => y.id === x.id) || x), ...b.filter(y => !a.some(x => x.id === y.id))];
  S.books = [...o.books.map(b => { const m = S.books.find(x => x.id === b.id); return m ? { ...b, ...m, stories: union(b.stories, m.stories) } : b; }), ...S.books.filter(b => !o.books.some(x => x.id === b.id))];
  S.sampleAdded = union(o.sampleAdded, S.sampleAdded);
  S.drafts = { ...o.drafts, ...S.drafts };
}
async function pull(first) {
  const r = await api.call('GET', 'state');
  if (!first && r.version === remote.version) return;
  const dirty = first || JSON.stringify(shared()) !== remote.sent;
  remote.version = r.version;
  if (r.state) {
    if (first && !localStorage.getItem(KEY + '-synced') || !first && dirty) mergeState(r.state);
    else for (const k of SHARED) S[k] = r.state[k] ?? S[k];
    remote.sent = JSON.stringify(r.state);
  }
  remote.ready = true;
  try { localStorage.setItem(KEY + '-synced', '1'); } catch {}
  save();
}
async function connect() {
  if (window.claude?.use) return;
  const h = await fetch('api/health').then(r => r.ok ? r.json() : null).catch(() => null);
  if (h?.app !== 'rensheng-riji') return;
  if (h.login) return sheet('请输入口令', '<label for="code">口令显示在电脑的启动窗口里</label><input id="code" inputmode="numeric" autocomplete="current-password">', btn('进入', 'login', 'check'));
  api = { ...Backend, ai: h.ai, asr: h.asr };
  try { await pull(true); render(); } catch { api = null; toast('本地服务没有回应，内容先存在这台设备里。'); }
}
addEventListener('visibilitychange', () => { if (!document.hidden && api && !iv && !['write', 'review', 'setup'].includes(route())) pull().then(() => render()).catch(() => {}); });
const sampleBook = () => ({ id: 'sample', name: '院子里的旧时光', who: '家庭合辑', sample: true, stories: [...SAMPLE.map(s => ({ ...s, sign: WHO, fixed: true })), ...S.sampleAdded] });
const getBook = id => id === 'sample' ? sampleBook() : S.books.find(b => b.id === id);
const curBook = () => S.books.find(b => b.id === S.cur) || S.books[0];
const topicsOf = name => CHAPTERS[name] || [
  ['最早的记忆', `说起「${name}」，您最早记得的是什么？`],
  ['难忘的一件事', `「${name}」里，哪件事您常跟人讲起？`],
  ['留在心里的话', `关于「${name}」，有哪句话您一直记着？`]];
const allTopics = b => b.chapters.flatMap(c => topicsOf(c).map((t, i) => ({ id: c + '/' + t[0], chap: c, name: t[0], qs: [...t.slice(1), `关于「${t[0]}」，您最先想起的是哪个画面？`], i })));
const isDone = (b, id) => b.stories.some(s => s.topic === id);
const nextTopic = b => allTopics(b).find(t => !isDone(b, t.id));
const FREE = { id: null, chap: '自由讲述', name: '一件往事', qs: ['想到哪件事，就从哪里讲起。'] };
function newBook(who, name, route, chapters) {
  const b = { id: uid(), who: who || '我', name: name || (who ? who + '的回忆录' : '我的回忆录'), route, chapters, stories: [] };
  S.books.push(b); S.cur = b.id; S.sel = null; save();
  return b;
}
const draftKey = t => t.book + '|' + (t.topic || 'free');
const hasWork = t => t && (t.raw.length || t.audio.length || t.text);
function startTask(bookId, t, qi = 0) {
  keepDraft();
  const k = bookId + '|' + (t.id || 'free');
  S.task = S.drafts[k] || { book: bookId, topic: t.id, chap: t.chap, name: t.name, q: t.qs[qi % t.qs.length], raw: [], audio: [], text: '', fu: 0, rev: null };
  delete S.drafts[k];
  save();
}
function keepDraft() { if (hasWork(S.task)) S.drafts[draftKey(S.task)] = S.task; }

// ---------- 小零件 ----------
let toastT;
function toast(m) { const t = $('#toast'); t.textContent = m; t.className = 'on'; clearTimeout(toastT); toastT = setTimeout(() => t.className = '', 3200); }
let sheetFrom;
function sheet(title, body, foot = '') {
  if (!$('#sheet').innerHTML) sheetFrom = document.activeElement;
  $('#sheet').innerHTML = `<div class="veil" data-a="close"></div><div class="modal" role="dialog" aria-modal="true" aria-labelledby="mt"><div class="mh"><h2 id="mt" tabindex="-1">${esc(title)}</h2><button type="button" class="ib" data-a="close" aria-label="关闭">${icon('close')}</button></div><div class="mb">${body}</div>${foot ? `<div class="mf">${foot}</div>` : ''}</div>`;
  $('#mt').focus();
}
function closeSheet() { if (!$('#sheet').innerHTML) return; $('#sheet').innerHTML = ''; sheetFrom?.isConnected && sheetFrom.focus(); }
const confirmSheet = (title, text, label, a) => sheet(title, `<p>${esc(text)}</p>`, btn('先不', 'close', '', 'line') + btn(label, a, 'check'));
const cover = (b, cls = '') => `<span class="cover ${cls}"><small>家 庭 回 忆 录</small><b>${esc(b.name)}</b><small>${esc(b.sample ? b.who : b.who + ' 记')}</small></span>`;
const steps = n => `<ol class="steps">${['讲一讲', '看故事', '成书'].map((s, i) => `<li class="${i + 1 < n ? 'ok' : i + 1 === n ? 'on' : ''}">${i + 1 < n ? icon('check') : `<i>${i + 1}</i>`}${s}</li>`).join('')}</ol>`;
const prog = (n, all) => `<span class="prog"><i style="width:${all ? Math.round(n / all * 100) : 0}%"></i></span>`;
const HOW = [['建一本书', '说说为谁记录，选一条讲述路线。'], ['挑个话题', '故事地图上，一个圆点就是一件往事。'], ['慢慢讲', '可以说，也可以写。讲漏了会帮您问一句。'], ['本人确认', '读一读，改一改，点头了才收进书里。满 10 篇就成书。']];
const bar = (main, links = []) => `<div class="bar">${main}${links.length ? `<div class="links">${links.join('')}</div>` : ''}</div>`;
const link = (label, a, ic, extra = '') => btn(label, a, ic, 'text', extra);

// ---------- 页面 ----------
const PARENT = { setup: 'home', outline: 'setup', map: 'home', tell: 'map', write: 'tell', review: 'write', saved: 'map', finished: 'works', works: 'home', me: 'home', toc: 'works', read: 'toc', voice: 'tell' };
const TAB = { home: 'home', map: 'map', tell: '', write: '', works: 'works', toc: 'works', me: 'me', setup: 'me', outline: 'me' };
let notice = '', openBook = 'sample', readAt = 0, focusMode = false, sync = null;

const PAGES = {
  home: () => {
    const b = curBook(), ts = b && allTopics(b), done = ts?.filter(t => isDone(b, t.id)).length, nx = b && nextTopic(b);
    return `<div class="home"><div class="hero">
    <img class="lake" src="img/lake.jpg?v=2" alt="湖边，大人牵着孩子的手看山">
    <div class="home-t">
      <h1>把故事留下<br>也把声音留住</h1>
      <p class="sub">您慢慢讲，我帮您写成故事。</p>
      ${btn('讲一篇新故事', 'new', 'mic')}
      ${b ? `<button type="button" class="card wide" data-a="go:map">${cover(b, 'xs')}<span><b class="serif">${esc(b.name)}</b><small>${done} / ${ts.length} 篇${nx ? ` · 下一篇：${esc(nx.name)}` : ''}</small>${prog(done, ts.length)}</span>${icon('right')}</button>` : ''}
      <div class="duo">
        <button type="button" class="card" data-a="setup-new"><span class="ic">${icon('book')}</span><b>从头做一本书</b><small>自己或亲友</small></button>
        <button type="button" class="card" data-a="go:map"><span class="ic">${icon('list')}</span><b>故事地图</b><small>挑个话题</small></button>
      </div>
    </div></div>
    <section class="sec"><div class="sec-h"><div><h2>听听家庭故事</h2><p class="sub">有声样书《院子里的旧时光》，故事为虚构</p></div>${link('看整本', 'toc:sample', 'book')}</div>
      <div class="shelf">${[0, 1, 4, 5].map(i => `<button type="button" class="tile" data-a="read:sample:${i}"><span class="pic"><img src="img/${SAMPLE[i].img}.jpg?v=2" alt=""><span class="go">${icon('play')}</span></span><b class="serif">${esc(SAMPLE[i].title)}</b><small>${esc(SAMPLE[i].chap)}</small></button>`).join('')}</div></section>
    <section class="sec"><div class="sec-h"><h2>四步做成一本书</h2></div><ol class="how4">${HOW.map(([t, d], i) => `<li><i>${i + 1}</i><b>${t}</b><span>${d}</span></li>`).join('')}</ol></section>
    </div>`;
  },

  setup: () => {
    const f = S.form ||= { self: true, who: '', name: '', route: 'std', extra: [] };
    return `<h1>为谁留下一本回忆录？</h1><p class="sub">可以自己讲，也可以陪家人一起记录。</p>
    <div class="panel">
      <div class="seg">${btn('我为自己记录', 'self:1', 'user', f.self ? 'pick on' : 'pick', `aria-pressed="${f.self}"`)}${btn('我为亲友记录', 'self:', 'book', f.self ? 'pick' : 'pick on', `aria-pressed="${!f.self}"`)}</div>
      <label for="who">讲述者称呼</label><input id="who" data-f="who" maxlength="12" value="${esc(f.who)}" placeholder="${f.self ? '可以留空，默认用「我」' : '比如：爸爸、外婆'}">
      <label for="bname">回忆录书名</label><input id="bname" data-f="name" maxlength="16" value="${esc(f.name)}" placeholder="留空则用讲述者称呼命名">
    </div>
    <h2>选择讲述路线</h2>
    <div class="trio">${Object.entries(ROUTES).map(([k, [n, c]]) => `<button type="button" class="pick ${f.route === k ? 'on' : ''}" aria-pressed="${f.route === k}" data-a="route:${k}"><b>${n}</b><small>${c.length} 章 · ${c.length * 3} 个话题</small></button>`).join('')}</div>
    <h2>哪些经历适合讲述者？</h2><p class="sub">选上的会加进大纲，不选也可以。</p>
    <div class="chips">${OPTIONAL.filter(c => !ROUTES[f.route][1].includes(c)).map(c => `<button type="button" class="pick ${f.extra.includes(c) ? 'on' : ''}" aria-pressed="${f.extra.includes(c)}" data-a="extra:${c}">${c}</button>`).join('')}</div>
    ${bar(btn('查看大纲', 'make', 'list'))}`;
  },

  outline: () => {
    const b = curBook(); if (!b) return PAGES.setup();
    return `<h1>安排采访大纲</h1><p class="sub">${b.chapters.length} 个篇章 · ${b.chapters.length * 3} 个话题。有记录的篇章可以调整顺序。</p>
    <ol class="panel rows">${b.chapters.map((c, i) => { const used = b.stories.some(s => s.chap === c); return `<li><i>${pad(i + 1)}</i><b>${esc(c)}</b>
      <button type="button" class="ib" data-a="move:${i}:-1" ${i ? '' : 'disabled'} aria-label="把${esc(c)}往前移">${icon('up')}</button>
      <button type="button" class="ib" data-a="move:${i}:1" ${i < b.chapters.length - 1 ? '' : 'disabled'} aria-label="把${esc(c)}往后移">${icon('down')}</button>
      <button type="button" class="mini" data-a="swap:${i}" ${used ? 'disabled' : ''} aria-label="替换${esc(c)}">替换</button>
      <button type="button" class="ib" data-a="drop:${i}" ${used || b.chapters.length < 2 ? 'disabled' : ''} aria-label="删去${esc(c)}">${icon('close')}</button></li>`; }).join('')}</ol>
    ${bar(`<div class="two">${btn('添加篇章', 'swap:', 'plus', 'line')}${btn('看看故事地图', 'go:map', 'check')}</div>`)}`;
  },

  map: () => {
    const b = curBook();
    if (!b) return `<div class="empty"><img class="lake" src="img/lake.jpg?v=2" alt=""><h1>还没有故事地图</h1><p>先说说这本书是为谁做的，再挑话题。</p>${btn('从头做一本书', 'setup-new', 'book')}${link('听一本家庭故事', 'toc:sample', 'sound')}</div>`;
    const ts = allTopics(b), nx = nextTopic(b), done = ts.filter(t => isDone(b, t.id)).length;
    const sel = ts.find(t => t.id === S.sel?.id) || nx || ts[0];
    if (S.sel?.id !== sel.id) S.sel = { id: sel.id, q: 0 };
    let n = 0;
    return `<div class="map"><div><div class="hrow"><h1>故事地图</h1>${link('调整大纲', 'go:outline', 'list')}</div>
      <div class="mapsum"><p class="sub"><span>点圆点，选想讲的故事</span><span>已完成 <strong>${done} / ${ts.length}</strong> 篇</span></p>${prog(done, ts.length)}</div>
      <div class="chaps">${b.chapters.map((c, ci) => `<section class="chap ${c === sel.chap ? 'on' : ''}"><h2><i>${pad(ci + 1)}</i>${esc(c)}<small>${ts.filter(t => t.chap === c && isDone(b, t.id)).length} / 3</small></h2><div class="nodes">${ts.filter(t => t.chap === c).map(t => {
        const d = isDone(b, t.id), draft = S.drafts[b.id + '|' + t.id] || (S.task?.book === b.id && S.task.topic === t.id && hasWork(S.task));
        return `<button type="button" class="node ${d ? 'ok' : ''} ${t.id === sel.id ? 'on' : ''}" data-a="pick:${esc(t.id)}" aria-pressed="${t.id === sel.id}"><span class="dot">${(n++, d) ? icon('check') : pad(n)}</span><b>${esc(t.name)}</b><small>${d ? '已完成' : draft ? '讲到一半' : t.id === nx?.id ? '下一篇' : '未开始'}</small></button>`;
      }).join('')}</div></section>`).join('')}</div></div>
      <div class="bar pickbar"><p class="kick">${esc(sel.chap)} / ${esc(sel.name)}</p><p class="q">${esc(sel.qs[S.sel.q % sel.qs.length])}</p>
      <div class="two">${isDone(b, sel.id) ? link('读这一篇', 'readtopic', 'book') : link('换个问法', 'reask', 'swap')}${btn(isDone(b, sel.id) ? '再讲一篇' : '讲这一篇', 'tellthis', 'mic')}</div></div></div>`;
  },

  tell: () => {
    const t = S.task; if (!t) return PAGES.map();
    const isS = t.book === 'sample';
    return `${steps(1)}<div class="tell">${isS ? '<img class="lake" src="img/lake.jpg?v=2" alt="">' : ''}<p class="kick c">${isS ? '最后一篇，留给您' : esc(t.chap)}</p><h1 class="ask">${esc(t.q)}</h1>
      ${hasWork(t) ? `<p class="note">上次讲的都留着，可以接着讲。</p>` : ''}
      ${isS ? `<button type="button" class="card wide" data-a="read:sample:0">${cover(sampleBook(), 'xs')}<span><b class="serif">先听听前九篇</b><small>院子里的旧时光 · 合成示例</small></span>${icon('play')}</button>` : '<p class="sub c">点「开始讲述」就能聊。<br>讲完可以看稿、听原声。</p>'}</div>
      ${bar(`<div id="ready">${btn('开始讲述', 'consent', 'mic')}</div>`, [link('用文字讲', 'go:write', 'feather'), link('换个话题', 'go:map', 'swap'), link('自由讲述', 'free')])}`;
  },

  write: () => {
    const t = S.task; if (!t) return PAGES.map();
    const more = t.raw.length > 0;
    return `${steps(1)}${notice ? `<p class="note">${esc(notice)}</p>` : ''}<h1 class="ask l">${esc(t.fuq || t.q)}</h1>
      <textarea id="story" data-t="text" rows="6" aria-label="您的故事" placeholder="${more ? '接着补充，之前讲的已保留…' : '在这里写下您的故事…'}">${esc(t.text)}</textarea>
      ${api?.ai && t.miss?.length ? link('把录音再转一次文字', 'rehear', 'swap') : ''}${t.audio.length ? `<p class="sub">已保存 ${clock(t.audio.reduce((n, c) => n + c.d, 0))} 的录音。</p>` : ''}
      ${more ? `<details><summary>看看刚才讲的</summary>${t.raw.map(r => paras(r.a)).join('')}</details>` : ''}
      ${bar(btn('整理成故事', 'organise', 'feather'), [link('回到话题', 'go:tell'), link('帮我润色', 'polish')])}`;
  },

  voice: () => `${steps(1)}<div class="voice"><p id="vt" class="vt">00:00</p><p id="vs" class="vs" aria-live="polite">正在接通…</p>
      <div class="wave" id="wave" aria-hidden="true">${'<i></i>'.repeat(33)}</div><h1 class="ask" id="vq">${esc(S.task?.q)}</h1><p class="sub c" id="vn"></p>
      <details class="caps"><summary>查看字幕</summary><div id="vc"><p class="sub">您讲的话会出现在这里。</p></div></details></div>
      <div class="bar"><div class="two v">${btn('静音', 'mute', '', 'line', 'id="mute" aria-pressed="false"')}${btn('先存下来', 'stash', 'stop', 'line')}</div>${btn('结束并看故事', 'endvoice', 'feather')}</div>`,

  review: () => {
    const t = S.task, r = t?.rev; if (!r) return PAGES.map();
    const b = getBook(t.book), n = b.stories.length + (t.edit ? 0 : 1);
    return `${steps(2)}${notice ? `<p class="note">${esc(notice)}</p>` : ''}<article class="story"><p class="kick">${esc(t.chap)}</p><h1>${esc(r.title)}</h1><p class="sub">${t.audio.length ? '我的原声' : esc(r.sign) + ' 记'}</p>
      ${link(t.audio.length ? '听原声' : '系统朗读', 'listen', t.audio.length ? 'play' : 'sound', 'id="listen"')}
      ${api?.ai && t.miss?.length ? `<p class="note warn">有 ${t.miss.length} 段录音还没转成文字，录音都在。${link('再转一次', 'rehear')}</p>` : ''}
      ${r.photo ? `<img class="photo" src="${esc(r.photo)}" alt="这篇故事的照片">` : ''}<div class="text">${paras(r.text)}</div>
      <div class="tools">${link('修改文字', 'edit', 'edit')}${link('再讲一点', 'more', 'mic')}${link('更多', 'moremenu')}</div>
      <details><summary>换一个署名</summary><label for="sign" class="sr">署名</label><input id="sign" data-r="sign" maxlength="12" value="${esc(r.sign)}"></details></article>
      ${bar(btn(t.edit ? '本人确认，保存修改' : n >= 10 ? '本人确认，收录并成书' : '本人确认，收进书里', 'confirm', 'check'))}`;
  },

  saved: () => {
    const l = S.last, b = l && getBook(l.book); if (!b) return PAGES.map();
    return `${steps(2)}<div class="mid"><div class="badge">${icon('check')}</div><p class="kick c">已收进《${esc(b.name)}》</p><h1>${esc(b.stories[l.i]?.title)}</h1><p>这篇故事已经保存。<br>已收录 ${b.stories.length} 篇，${b.stories.length < 10 ? '满 10 篇可成书。' : '已经成书。'}</p></div>
      ${bar(btn('去下一站', 'go:map', 'next'), [link('回到首页', 'go:home'), link('读这篇故事', `read:${b.id}:${l.i}`)])}`;
  },

  finished: () => {
    const l = S.last, b = l && getBook(l.book); if (!b) return PAGES.works();
    return `${steps(3)}<div class="mid"><p class="kick c">已保存到作品</p><h1>您的书做好了</h1>${cover(b, 'lg')}<p>《${esc(b.stories[l.i]?.title)}》已收进这本书。<br>共 ${b.stories.length} 篇故事。</p></div>
      ${bar(btn('翻到我的故事', `read:${b.id}:${l.i}`, 'book'), [link('保存有声书', 'export:' + b.id, 'save'), link('再讲一篇', b.sample ? 'add' : 'go:map', 'mic')])}`;
  },

  works: () => `<h1>我的作品</h1><p class="sub">${S.books.length ? '保存成有声书以后，没有网络，家人也能翻开。' : '还没有自己的书。讲好的故事收进书里以后，会放在这里。'}</p>
      <div class="books">${[...S.books, sampleBook()].map(b => `<button type="button" class="book" data-a="toc:${b.id}"><span class="stand">${cover(b, 'md')}</span><b class="serif">${esc(b.name)}</b><small>${b.sample ? '有声样书' : '已收录'} ${b.stories.length} 篇</small></button>`).join('')}
      <button type="button" class="book add" data-a="setup-new"><span class="ic">${icon('plus')}</span><b>从头做一本书</b><small>自己或亲友</small></button></div>`,

  toc: () => {
    const b = getBook(openBook); if (!b) return PAGES.works();
    return `<div class="toc"><div class="toc-c">${cover(b, 'lg')}</div><div><p class="kick">家庭回忆录 · ${b.stories.length} 篇</p><h1>${esc(b.name)}</h1>
      <div class="acts">${btn('从头听', `playall:${b.id}`, 'play', 'main', b.stories.length ? '' : 'disabled')}${link('保存有声书', 'export:' + b.id, '', b.stories.length ? '' : 'disabled')}${b.sample ? link('给这本书加一篇', 'add') : link('继续讲', 'usebook:' + b.id)}</div>
      ${b.stories.length ? `<ol class="list">${b.stories.map((s, i) => `<li><button type="button" data-a="read:${b.id}:${i}"><i>${pad(i + 1)}</i>${art(s) ? `<img src="${esc(art(s))}" alt="">` : '<span class="noart"></span>'}<span><b class="serif">${esc(s.title)}</b><small>${esc(s.chap)}</small></span>${icon('play')}</button></li>`).join('')}</ol>` : '<p class="sub">这本书还没有故事。</p>'}
      ${b.sample ? '<p class="tiny">样书故事为虚构。除第 10 篇模拟采访外，声音由系统朗读。</p>' : link('删除这本书', 'askdel:' + b.id)}</div></div>`;
  },

  read: () => {
    const b = getBook(openBook), s = b?.stories[readAt]; if (!s) return PAGES.works();
    const N = b.stories.length, a = art(s), pic = a && !s.small ? `<figure><img src="${esc(a)}" alt="${esc(s.title)}"><figcaption>${s.photo ? '家庭照片' : '故事插画'}</figcaption></figure>` : `<figure class="plain"><span>${esc(s.title)}</span></figure>`;
    const kick = `<p class="kick">${pad(readAt + 1)} / ${esc(s.chap)} · ${esc(s.sign)}</p>`;
    return `<div class="read ${focusMode ? 'focus' : ''}">${pic}<article>${kick}<h1>${esc(s.title)}</h1>${focusMode ? '' : `<div class="text">${paras(s.text)}</div><p class="end">${readAt === N - 1 ? `— ${esc(b.name)} · 终 —` : esc(s.end || '')}</p>${s.fixed ? '' : link('修改这一篇', 'reedit', 'edit')}`}</article></div>
      <div class="bar player"><div class="pl"><div class="seek"><input type="range" id="seek" min="0" max="1000" value="0" aria-label="播放进度"><span id="ptime"></span></div>
      <div class="pl-a">${link('‹ 上一篇', 'turn:-1', '', readAt ? '' : 'disabled')}<button type="button" class="b main" data-a="toggle" id="pp"></button>${link('下一篇 ›', 'turn:1', '', readAt < N - 1 ? '' : 'disabled')}</div>
      <div class="pl-b">${link(focusMode ? '看书稿' : '专心听', 'focus')}${link(`目录 ${readAt + 1} / ${N}`, 'toc:' + b.id)}${link(S.auto ? '连播已开' : '连播已关', 'auto', '', `aria-pressed="${S.auto}"`)}</div></div></div>`;
  },

  me: () => {
    const b = curBook();
    return `<h1>我的</h1><div class="panel rows2">
      <button type="button" data-a="big" aria-pressed="${S.big}"><span class="ic">${icon('user')}</span><b>适老版</b><small>字和按钮更大</small><span class="sw"></span></button>
      <button type="button" data-a="help"><span class="ic">${icon('list')}</span><b>怎么用</b><small>四步做成一本书</small>${icon('right')}</button></div>
      <h2>正在做的书</h2>${S.books.length ? `<div class="panel rows2">${S.books.map(x => `<button type="button" data-a="usebook:${x.id}">${cover(x, 'xs')}<b>${esc(x.name)}</b><small>${esc(x.who)} · 已收录 ${x.stories.length} 篇</small><em>${x.id === b?.id ? '正在讲' : '切换'}</em></button>`).join('')}</div>` : '<p class="sub">还没有。为自己或亲友做一本都可以。</p>'}
      ${btn('从头做一本书', 'setup-new', 'plus', 'line')}
      <h2>内容存在哪里</h2><p>${api ? '文字、照片和录音存在运行这个网站的电脑上，用同一个网址打开就能接着讲。' : '文字、照片和录音只存在这台设备的浏览器里，换设备或清理浏览器就看不到了。'}请常用「保存有声书」留一份。</p>
      ${btn(api ? '清空全部内容' : '清空这台设备上的内容', 'askclear', '', 'text danger')}`;
  },
};
const art = s => s.photo || (s.img ? `img/${s.img}.jpg?v=2` : '');

// ---------- 渲染 ----------
const route = () => { const r = location.hash.slice(1); return PAGES[r] ? r : 'home'; };
const go = r => { if (route() === r && location.hash) render(); else location.hash = r; };
let shown = '';
const player = new Player(() => {
  if (route() === 'review') { const l = $('#listen span'); if (l) l.textContent = player.playing ? '停一下' : S.task?.audio.length ? '听原声' : '系统朗读'; return; }
  const p = $('#pp'); if (!p) return;
  const label = player.playing ? '暂停' : player.clips ? '听原声' : '听朗读';
  if (p.dataset.l !== label) { p.dataset.l = label; p.innerHTML = (player.playing ? '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M8.500 5v14M15.500 5v14"/></svg>' : icon('play')) + `<span>${label}</span>`; }
  const f = player.total ? player.pos / player.total : 0, k = $('#seek');
  if (document.activeElement !== k || player.playing) k.value = f * 1000;
  k.style.setProperty('--f', f * 100 + '%');
  $('#ptime').textContent = clock(player.pos) + ' / ' + clock(player.total);
}, () => {
  if (route() !== 'read' || !S.auto) return;
  if (readAt < getBook(openBook).stories.length - 1) { readAt++; render(); player.load(getBook(openBook).stories[readAt]).then(() => player.play()); }
});
let iv = null; // 正在进行的采访

function render(keep) {
  const r = route(), changed = r !== shown;
  if (changed) {
    player.stop();
    if (shown === 'voice' && iv) leaveVoice();
    if (!['write', 'review'].includes(r)) notice = '';
    closeSheet();
  }
  if (r === 'voice' && !iv) { go('tell'); return; }
  const top = scrollY;
  shown = r;
  document.documentElement.classList.toggle('big', S.big);
  document.body.dataset.r = r;
  const main = $('#main');
  main.innerHTML = PAGES[r]();
  if (changed) { main.classList.remove('in'); void main.offsetWidth; main.classList.add('in'); }
  const isTab = ['home', 'map', 'works', 'me'].includes(r);
  $('#lead').innerHTML = r === 'home' ? '<button type="button" class="b text" data-a="help">怎么用</button>' : isTab ? '' : `<button type="button" class="ib" data-a="back" aria-label="返回">${icon('back')}</button>`;
  $('#crumb').innerHTML = isTab ? '' : link('返回', 'back', 'back');
  $('#elder').textContent = S.big ? '标准版' : '适老版';
  const side = SIDES[r];
  $('#side').innerHTML = side ? `<h2>${side[1]}</h2><p>${side[2]}</p><img src="img/${side[0]}.jpg?v=2" alt="">` : '';
  const tab = TAB[r];
  document.querySelectorAll('.nav').forEach(n => n.innerHTML = [['home', '首页', 'home'], ['map', '故事', 'book'], ['works', '作品', 'image'], ['me', '我的', 'user']].map(([k, l, ic]) => `<a href="#${k}" ${tab === k ? 'aria-current="page"' : ''}>${icon(ic)}<span>${l}</span></a>`).join(''));
  if (r === 'read') { const s = getBook(openBook)?.stories[readAt]; if (s && player.story !== openBook + readAt) { player.story = openBook + readAt; player.load(s); } else player.onChange(); }
  scrollTo(0, changed ? 0 : top);
  save();
}
addEventListener('hashchange', () => render());

// ---------- 整理 ----------
const joinTurns = turns => turns.map(t => t.a.trim()).filter(Boolean).join('\n\n');
function buildReview() {
  const t = S.task, b = getBook(t.book);
  t.rev ||= { title: t.name, text: '', sign: t.book === 'sample' ? '我' : b.who, used: 0, prev: null, photo: '' };
  const add = joinTurns(t.raw.slice(t.rev.used));
  if (add) { if (t.rev.text) t.rev.prev = { title: t.rev.title, text: t.rev.text }; t.rev.text = [t.rev.text, add].filter(Boolean).join('\n\n'); }
  t.rev.used = t.raw.length;
}
function takeText() {
  const t = S.task, v = t.text.trim();
  if (v) { t.raw.push({ q: t.fuq || t.q, a: v }); t.text = ''; }
  return v;
}
async function organise() {
  const t = S.task, first = !t.raw.length, v = takeText();
  if (!t.raw.length) return toast('先写一两句，想到什么写什么。');
  if (first && v.length < 80 && !t.fu) {
    t.fuq = FOLLOWUPS[t.fu++]; notice = '刚才的内容已保留。';
    if (api?.ai) {
      busy('正在想怎么问…');
      const o = await Promise.race([api.turn({ topic: t.name, turns: t.raw }), new Promise(ok => setTimeout(ok, 12000))]).catch(e => { toast(e.message); });
      if (S.task !== t || route() !== 'write') return;
      if (o?.next) t.fuq = o.next;
    }
    return render();
  }
  finishStory();
}
function busy(label) { const b = $('.bar .main'); if (b) { b.disabled = true; b.querySelector('span').textContent = label; } }
// 讲完以后：接通 Gemini 就请它成稿，否则把讲的话按顺序放好
function finishStory() {
  const done = '故事整理好了，读一读，看看像不像您说的。';
  if (api?.ai && S.task.raw.length > (S.task.rev?.used || 0)) return polish(done);
  buildReview(); notice = done; go('review');
}
let ask = null; // Claude 页面里才有的 AI 能力；单独部署时为空
let saver = null;
if (window.claude?.use) {
  claude.use('sample').then(f => ask = f).catch(() => {});
  claude.use('downloads').then(f => saver = f).catch(() => {});
}
async function polish(done) {
  const t = S.task;
  takeText();
  if (!t.raw.length && !t.rev?.text) return toast('先写一两句，再帮您润色。');
  buildReview();
  const r = t.rev, old = { title: r.title, text: r.text };
  const light = () => r.text.replace(/(嗯+|呃+|额+)[，、。]?/g, '').replace(/(那个|这个|就是说?)[，、](?=\1)/g, '').replace(/，{2,}/g, '，');
  if (!ask && !api?.ai) {
    r.text = light(); r.prev = old;
    notice = '已去掉口头语。这里没有接通 AI，其余文字没有改动。';
    return go('review');
  }
  notice = done ? 'AI 正在整理成故事，请稍等。下面是您讲的原话。' : 'AI 正在润色，请稍等…'; go('review'); if (shown === 'review') render();
  try {
    const out = api?.ai ? await api.story({ topic: t.name, text: r.text }) : await ask.json(`你在帮一位长辈整理口述回忆。请把下面的讲述理顺成一篇短文。\n要求：只用讲述里有的事实，不添加任何人物、地点、时间、感受或细节；保留第一人称和说话的口气；去掉口头语和重复；分成短段落，段落之间空一行；取一个不超过 12 个字的朴素标题。\n只返回 JSON：{"title":"…","text":"…"}\n\n话题：${t.q}\n讲述：\n${r.text}`);
    if (typeof out?.text !== 'string' || !out.text.trim()) throw 0;
    if (S.task !== t || r.text !== old.text || r.title !== old.title) return; // 等的时候已经动手改了，就不覆盖
    r.prev = old; r.text = out.text.trim();
    if (r.title === t.name && typeof out.title === 'string' && out.title) r.title = out.title.slice(0, 20);
    notice = (done || 'AI 润色好了。') + '请核对有没有写错，想换回原话，点「修改文字」里的「载入上一稿」。';
  } catch (e) { notice = (e?.message && e.status ? e.message : '') + '这次没能用 AI 整理，下面是您讲的原话。'; }
  save();
  if (route() === 'review' && S.task === t) render();
}
function confirmStory() {
  const t = S.task, r = t.rev;
  if (!r.text.trim()) return toast('这篇还没有文字。');
  const s = { id: uid(), topic: t.topic, chap: t.book === 'sample' ? '我的故事' : t.chap, title: r.title.trim() || t.name, text: r.text, raw: t.raw, sign: r.sign.trim() || '我', audio: t.audio, photo: r.photo, img: t.img || '', q: t.q };
  const list = t.book === 'sample' ? S.sampleAdded : getBook(t.book).stories;
  let i;
  if (t.edit) { i = list.findIndex(x => x.id === t.edit); s.id = t.edit; }
  if (i >= 0) list[i] = s; else { list.push(s); i = list.length - 1; }
  if (t.book === 'sample') i += SAMPLE.length;
  S.last = { book: t.book, i }; S.task = null; S.sel = null;
  delete S.drafts[draftKey(t)];
  player.story = null; save();
  if (t.edit) { openBook = t.book; readAt = i; toast('已保存修改。'); return go('read'); }
  go(getBook(S.last.book).stories.length >= 10 ? 'finished' : 'saved');
}

// ---------- 语音 ----------
const ui = {
  state(s, q) { if ($('#vs')) { $('#vs').textContent = s; $('#vq').textContent = q; } },
  note(s) { if ($('#vn')) $('#vn').textContent = s; },
  time(s) { if ($('#vt')) $('#vt').textContent = pad(Math.floor(s / 60)) + ':' + pad(Math.floor(s % 60)); },
  wave(l) { document.querySelectorAll('#wave i').forEach((e, i) => { const m = 1 - Math.abs(i - 16) / 18; e.style.height = 3 + m * (4 + l * 46 * (0.45 + Math.random() * 0.55)) + 'px'; }); },
  caption(turns, tail = '') { if ($('#vc')) $('#vc').innerHTML = turns.map((t, i) => `<p class="cq">${esc(t.q)}</p><p>${esc(t.a + (i === turns.length - 1 ? tail : ''))}</p>`).join(''); },
  limit() { act.endvoice(); },
};
class Demo { // 用虚构素材模拟的采访
  constructor() { this.demo = true; this.sec = 0; }
  async start() {
    const a = this.el = new Audio('audio/interview.mp3');
    a.onended = () => { if (iv === this) act.endvoice(); };
    ui.note('模拟演示：虚构素材，合成配音。没有在录您的声音。');
    try { await a.play(); } catch { ui.note('声音没能播放，可以直接点「结束并看故事」。'); }
    this.timer = setInterval(() => {
      this.sec = a.currentTime;
      const c = DEMO.cues.filter(c => c[0] <= this.sec).at(-1);
      ui.state(c[1] === 'ask' ? '采访者在说，可以插话' : '正在听您讲', DEMO.q[c[2]]);
      ui.time(this.sec); ui.wave(a.paused ? 0 : 0.35 + Math.random() * 0.4);
      ui.caption(this.turns());
    }, 120);
  }
  turns() { const said = DEMO.cues.filter(c => c[0] <= this.sec && c[1] === 'say').length, asked = this.sec >= DEMO.cues[2][0] ? 2 : 1; return DEMO.q.slice(0, asked).map((q, i) => ({ q, a: i < said ? DEMO.a[i] : '' })); }
  mute() { return this.el.muted = !this.el.muted; }
  async finish() { clearInterval(this.timer); this.el.onended = null; this.el.pause(); return null; }
}
async function beginVoice(obj) {
  iv = obj;
  try {
    if (obj.demo) { go('voice'); render(); await obj.start(); return; }
    toast('请在浏览器弹窗里允许使用麦克风。');
    obj.ui = ui; go('voice'); render();
    await obj.start();
  } catch {
    if (iv === obj) iv = null;
    obj.finish?.();
    go('tell');
    setTimeout(() => sheet('麦克风没有接通', '<p>可能是没有允许使用麦克风，或者这里不支持录音。可以改用文字讲，也可以先看一段模拟采访。</p>', btn('看模拟采访', 'demo', 'play', 'line') + btn('用文字讲', 'go:write', 'feather')), 60);
  }
}
async function collectVoice(obj) {
  const t = S.task, out = await obj.finish();
  if (!out) return false;
  t.raw.push(...out.turns);
  t.audio.push(...out.clips);
  if (api?.ai && out.miss.length) t.miss = [...(t.miss || []), ...out.miss];
  save();
  return out;
}
function leaveVoice() { const o = iv; iv = null; if (o.demo) o.finish(); else collectVoice(o).then(r => r && (r.clips.length || r.turns.length) && toast('刚才讲的已经存下来。')); }

// ---------- 有声书 ----------
const toData = url => fetch(url).then(r => r.ok ? r.blob() : Promise.reject()).then(blobData);
const blobData = b => new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = no; f.readAsDataURL(b); });
async function exportBook(id) {
  const b = getBook(id);
  toast('正在装订有声书…');
  let missing = 0;
  const items = await Promise.all(b.stories.map(async s => {
    const pic = s.photo || (art(s) && !s.small ? await toData(art(s)).catch(() => '') : '');
    const clips = [];
    for (const c of s.audio || []) {
      const d = c.src ? await toData(c.src).catch(() => null) : await DB.get(c.k).then(x => x && blobData(x)).catch(() => null);
      d ? clips.push(d) : missing++;
    }
    return { title: s.title, text: s.text, sign: s.sign, chap: s.chap, pic, clips };
  }));
  const html = `<!DOCTYPE html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(b.name)}</title><style>body{margin:0;background:#fbf7ef;color:#26352f;font:18px/2 "PingFang SC","Microsoft YaHei",sans-serif}header{background:#294e44;color:#f5f4ed;text-align:center;padding:18vh 24px}h1,h2,p{font-family:"Songti SC","Noto Serif SC",SimSun,serif}h1{font-size:40px;margin:16px 0}article{max-width:680px;margin:0 auto;padding:48px 20px;border-bottom:1px solid #ded6c6}img{width:100%;border-radius:8px}small{color:#9a4528}h2{font-size:28px;margin:8px 0}audio{width:100%;margin:8px 0}button{font:inherit;border:0;border-radius:10px;background:#294e44;color:#fff;padding:6px 24px}</style><header>家庭回忆录<h1>${esc(b.name)}</h1>${esc(b.who)} · 共 ${items.length} 篇</header>${items.map((s, i) => `<article><small>${pad(i + 1)} / ${esc(s.chap)} · ${esc(s.sign)}</small><h2>${esc(s.title)}</h2>${s.pic ? `<img alt="" src="${s.pic}">` : ''}${s.clips.map(c => `<audio controls src="${c}"></audio>`).join('') || '<button>听朗读</button>'}<div>${paras(s.text)}</div></article>`).join('')}<script>document.querySelectorAll('button').forEach(b=>b.onclick=()=>{const on=b.textContent==='停一下';speechSynthesis.cancel();document.querySelectorAll('button').forEach(x=>x.textContent='听朗读');if(on)return;b.textContent='停一下';const ps=[...b.parentNode.querySelectorAll('p')];ps.forEach((p,i)=>{const u=new SpeechSynthesisUtterance(p.textContent);u.lang='zh-CN';u.rate=.9;if(i===ps.length-1)u.onend=()=>b.textContent='听朗读';speechSynthesis.speak(u)})})<\/script></html>`;
  const lost = missing ? '有录音没找到，已跳过。' : '';
  if (await saveFile(b.name + '.html', html, 'text/html')) toast('已交给浏览器下载，保存后可离线听。' + lost);
}
async function saveFile(filename, text, type) {
  const data = new Blob([text], { type });
  if (window.claude?.use) {
    if (!saver) { toast('这里暂时不能下载，请用电脑浏览器打开再试。'); return false; }
    try { await saver.save({ filename, data }); return true; } catch { toast('没有保存，可以再点一次。'); return false; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(data); a.download = filename; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  return true;
}

// ---------- 操作 ----------
const act = {
  go: r => { closeSheet(); go(r); },
  back() {
    const r = route();
    if (r === 'write' && S.task?.rev) return go('review');
    if (r === 'read') return act.toc(openBook);
    if (r === 'review') { const t = S.task; if (t?.edit) { S.task = null; return go('read'); } return go(t?.book === 'sample' ? 'toc' : 'map'); }
    if (r === 'tell' && S.task?.rev) return go('review');
    if (r === 'tell' && S.task?.book === 'sample') return act.toc('sample');
    go(PARENT[r] || 'home');
  },
  close: closeSheet,
  big() { S.big = !S.big; render(); },
  help: () => sheet('怎么用', `<ol class="how">${HOW.map(([t, d]) => `<li><b>${t}</b><span>${d}</span></li>`).join('')}</ol>`, btn('知道了', 'close', 'check')),
  new() {
    const b = curBook() || newBook('', '', 'std', [...ROUTES.std[1]]);
    startTask(b.id, nextTopic(b) || FREE); go('tell');
  },
  'setup-new'() { S.form = null; closeSheet(); go('setup'); },
  self(v) { S.form.self = !!v; render(); },
  route(k) { S.form.route = k; S.form.extra = S.form.extra.filter(c => !ROUTES[k][1].includes(c)); render(); },
  extra(c) { const e = S.form.extra, i = e.indexOf(c); i < 0 ? e.push(c) : e.splice(i, 1); render(); },
  make() {
    const f = S.form;
    if (!f.self && !f.who.trim()) { toast('先填一下讲述者的称呼。'); return $('#who').focus(); }
    const ch = [...ROUTES[f.route][1]];
    ch.splice(ch.length - 1, 0, ...f.extra);
    const old = getBook(f.id);
    if (old && !old.stories.length) Object.assign(old, { who: f.who.trim() || '我', name: f.name.trim() || (f.who.trim() || '我') + '的回忆录', route: f.route, chapters: ch }), S.cur = old.id, S.sel = null;
    else f.id = newBook(f.who.trim(), f.name.trim(), f.route, ch).id;
    go('outline');
  },
  move(i, d) { const c = curBook().chapters; i = +i; const [x] = c.splice(i, 1); c.splice(i + +d, 0, x); render(); },
  drop(i) { const [c] = curBook().chapters.splice(+i, 1); render(); toast(`已删去「${c}」，可以用「添加篇章」加回来。`); },
  swap(i) {
    const has = curBook().chapters, pool = [...OPTIONAL, ...Object.keys(CHAPTERS).slice(0, 6)].filter(c => !has.includes(c));
    sheet(i === '' ? '添加篇章' : '替换篇章', `<div class="chips g3">${pool.map(c => `<button type="button" class="pick" data-a="put:${i}:${c}">${c}</button>`).join('')}</div><label for="own">或者自己写一个</label><div class="own"><input id="own" maxlength="10" placeholder="比如：养花的日子">${btn('加上', `putown:${i}`, '', 'main')}</div>`);
  },
  put(i, c) { const ch = curBook().chapters; i === '' ? ch.push(c) : ch[+i] = c; closeSheet(); render(); },
  putown(i) { const c = $('#own').value.trim().replace(/[/|:]/g, ' '); if (!c) return $('#own').focus(); if (curBook().chapters.includes(c)) return toast('大纲里已经有这一章了。'); act.put(i, c); },
  pick(...id) { S.sel = { id: id.join(':'), q: 0 }; render(); },
  reask() { S.sel.q++; render(); },
  tellthis() { const b = curBook(), t = allTopics(b).find(t => t.id === S.sel.id); startTask(b.id, t, S.sel.q); if (!hasWork(S.task)) S.task.q = t.qs[S.sel.q % t.qs.length]; go('tell'); },
  readtopic() { const b = curBook(); act.read(b.id, b.stories.findIndex(s => s.topic === S.sel.id)); },
  free() { const b = S.task.book; startTask(b, FREE); render(); },
  add() { startTask('sample', { id: null, chap: '我的故事', name: '我的一篇故事', qs: [DEMO.q[0]] }); go('tell'); },
  consent() {
    $('#ready').innerHTML = `<p class="consent">${api?.ai && api.asr ? '录音存在运行这个网站的电脑上，也在那里转成文字。文字会发给谷歌 Gemini 追问和整理；本地转写出错时，才会把录音发给它。免费版的内容可能被谷歌用来改进产品，请先别讲隐私。' : api?.ai ? '录音存在运行这个网站的电脑上，并会发给谷歌 Gemini 转成文字和追问。免费版的内容可能被谷歌用来改进产品，请先别讲隐私。' : '录音只存在这台设备的浏览器里。转成文字用的是浏览器自带的服务，声音可能会传给浏览器厂商。'}最长 30 分钟，随时可结束。</p><div class="two">${btn('先不讲', 'unready', '', 'line')}${btn('同意并接通', 'voice', 'mic')}</div>${link('先看一段模拟采访', 'demo', 'play')}`;
  },
  unready() { render(); },
  voice() { const o = new Interview(S.task.fuq || S.task.q, ui); o.topic = S.task.name; beginVoice(o); },
  demo() {
    closeSheet();
    startTask('sample', { id: 'demo', chap: '我的故事', name: DEMO.title, qs: [DEMO.q[0]] });
    Object.assign(S.task, { raw: [], audio: [], text: '', rev: null, img: 'lathe', demo: true });
    beginVoice(new Demo());
  },
  mute() { const m = iv.mute(); $('#mute span').textContent = m ? '取消静音' : '静音'; $('#mute').setAttribute('aria-pressed', m); },
  async stash() {
    const o = iv; if (!o) return; iv = null;
    if (o.demo) { await o.finish(); S.task = null; toast('模拟演示不会保存。'); return act.toc('sample'); }
    await collectVoice(o); toast('存下来了，下次接着讲。'); go(S.task.book === 'sample' ? 'tell' : 'map');
  },
  async endvoice() {
    const o = iv; if (!o) return; iv = null;
    const t = S.task;
    if (o.demo) {
      await o.finish();
      t.raw = DEMO.q.map((q, i) => ({ q, a: DEMO.a[i] })); t.audio = [{ src: 'audio/story10.mp3', d: 17.6 }];
      t.rev = { title: DEMO.title, text: DEMO.text, sign: '我', used: 2, prev: null, photo: '' };
      notice = '故事整理好了，读一读，看看像不像您说的。';
      return go('review');
    }
    if (api?.ai) { ui.state('正在把您讲的转成文字…', t.q); busy('请稍等…'); }
    const had = t.raw.length, out = await collectVoice(o);
    if (S.task !== t || route() !== 'voice') return;
    if (t.raw.length === had) {
      if (!out?.clips.length) { toast('还没录到声音。'); return go('tell'); }
      notice = '录音已保存，但没能转成文字。' + (t.miss?.length ? '可以再转一次，也可以直接写几句。' : '请补上几句，录音会跟着这篇故事。');
      return go('write');
    }
    finishStory();
  },
  organise, polish: () => polish(), confirm: confirmStory,
  listen() { const t = S.task; if (player.playing) return player.pause(); player.story = null; player.load({ title: t.rev.title, text: t.rev.text, audio: t.audio }).then(() => player.play()); },
  edit() {
    const r = S.task.rev;
    sheet('编辑与对照', `<label for="et">故事标题</label><input id="et" maxlength="24" value="${esc(r.title)}"><textarea id="ex" rows="9" aria-label="故事正文">${esc(r.text)}</textarea><details><summary>对照讲述原文</summary>${S.task.raw.map(x => `<p class="cq">${esc(x.q)}</p><p>${esc(x.a)}</p>`).join('')}</details>`,
      btn('载入上一稿', 'prev', '', 'line', r.prev ? '' : 'disabled') + btn('保存修改', 'saveedit', 'check'));
  },
  prev() { const p = S.task.rev.prev; $('#et').value = p.title; $('#ex').value = p.text; toast('已载入上一稿，点「保存修改」生效。'); },
  saveedit() {
    const r = S.task.rev, title = $('#et').value.trim() || r.title, text = $('#ex').value.trim();
    if (!text) return toast('正文不能空着。');
    if (title !== r.title || text !== r.text) { r.prev = { title: r.title, text: r.text }; r.title = title; r.text = text; player.stop(); }
    notice = '已保存修改。'; closeSheet(); render();
  },
  more() { const t = S.task; t.fuq = FOLLOWUPS[t.fu++ % FOLLOWUPS.length]; notice = '刚才的内容已保留。'; if (t.demo) return go('write'); sheet('再讲一点', `<p>${esc(t.fuq)}</p>`, btn('用文字讲', 'go:write', 'feather', 'line') + btn('接着说', 'voice2', 'mic')); },
  async rehear() {
    const t = S.task, had = t.raw.length;
    toast('正在转文字，请稍等…');
    for (const m of [...t.miss]) {
      try { const o = await api.turn({ k: m.k, topic: t.name, turns: [{ q: m.q, a: '' }] }); t.miss = t.miss.filter(x => x !== m); if (o.transcript.trim()) t.raw.push({ q: m.q, a: o.transcript.trim() }); }
      catch (e) { toast(e.message); break; }
    }
    save();
    if (S.task !== t) return;
    if (t.raw.length > had) finishStory(); else render();
  },
  voice2() { closeSheet(); act.voice(); },
  moremenu: () => sheet('这篇故事', `<div class="menu">${link('回顾对话', 'talk', 'sound')}${link('请 AI 润色', 'polish2', 'feather')}<label class="b text" for="photo">${icon('image')}<span>${S.task.rev.photo ? '换一张照片' : '加一张照片'}</span></label><input type="file" id="photo" class="sr" accept="image/*">${link('导出文字', 'txt', 'save')}${link('家人协助核对', 'family', 'user')}</div>`),
  polish2() { closeSheet(); polish(); },
  talk: () => sheet('这次讲述', `<p class="sub">以下为题目和您讲的内容。</p>${S.task.raw.map(x => `<div class="turn"><p class="cq">${esc(x.q)}</p><p>${esc(x.a)}</p></div>`).join('')}`),
  async txt() { const r = S.task.rev; if (await saveFile(r.title + '.txt', `${r.title}\n${r.sign}\n\n${r.text}`, 'text/plain')) toast('已交给浏览器下载。'); },
  family() {
    const r = S.task.rev;
    sheet('家人协助核对', `<p>复制下面这段，发给家人看看人名、地点和年份对不对。</p><textarea id="fam" rows="8" readonly aria-label="发给家人的内容">${esc(`请帮忙看看这篇故事，人名、地点、年份有没有记错：\n\n《${r.title}》\n${r.text}`)}</textarea>`, btn('复制', 'copy', 'check'));
  },
  async copy() { const f = $('#fam'); try { await navigator.clipboard.writeText(f.value); toast('已复制，可以粘贴给家人。'); } catch { f.select(); toast('请长按选中的文字来复制。'); } },
  toc(id) { openBook = id; closeSheet(); go('toc'); },
  read(id, i) { openBook = id; readAt = +i; focusMode = false; closeSheet(); go('read'); },
  playall(id) { act.read(id, 0); player.story = id + 0; player.load(getBook(id).stories[0]).then(() => { if (route() === 'read') player.play(); }); },
  turn(d) { const on = player.playing; readAt += +d; player.stop(); player.story = openBook + readAt; const p = player.load(getBook(openBook).stories[readAt]); render(); scrollTo(0, 0); if (on) p.then(() => player.play()); },
  toggle: () => player.toggle(),
  focus() { focusMode = !focusMode; render(); refreshPlayer(); },
  auto() { S.auto = !S.auto; render(); refreshPlayer(); },
  reedit() {
    const b = getBook(openBook), s = b.stories[readAt];
    keepDraft();
    S.task = { book: openBook, topic: s.topic, chap: s.chap, name: s.title, q: s.q, raw: s.raw.slice(), audio: s.audio.slice(), text: '', fu: 0, edit: s.id, img: s.img, rev: { title: s.title, text: s.text, sign: s.sign, used: s.raw.length, prev: null, photo: s.photo } };
    go('review');
  },
  usebook(id) { S.cur = id; S.sel = null; go('map'); },
  export: exportBook,
  askdel(id) { confirmSheet('删除这本书？', `《${getBook(id).name}》里的 ${getBook(id).stories.length} 篇故事会一起删掉，不能找回。`, '删除', 'del:' + id); },
  del(id) { S.books = S.books.filter(b => b.id !== id); if (S.task?.book === id) S.task = null; for (const k in S.drafts) if (k.startsWith(id + '|')) delete S.drafts[k]; if (S.cur === id) S.cur = null; closeSheet(); go('works'); },
  askclear() { confirmSheet('清空所有内容？', '这台设备上的书、照片和录音都会删掉，不能找回。', '清空', 'clear'); },
  async clear() { S = { big: S.big, books: [], cur: null, sampleAdded: [], task: null, drafts: {}, form: null, sel: null, last: null, auto: true }; closeSheet(); await DB.clear().catch(() => {}); if (api) { try { const r = await api.call('DELETE', 'all'); remote.version = r.version; remote.sent = JSON.stringify(shared()); } catch { toast('电脑上的内容没能清空，请再试一次。'); return location.reload(); } } save(); toast('已清空。'); go('home'); },
};
act.login = async () => {
  try { await Backend.call('POST', 'login', { code: $('#code').value }); closeSheet(); connect(); } catch (e) { toast(e.message); $('#code').focus(); }
};
const refreshPlayer = () => player.onChange();

document.addEventListener('click', e => {
  const el = e.target.closest('[data-a]');
  if (!el || el.disabled) return;
  const [name, ...args] = el.dataset.a.split(':');
  act[name]?.(...args);
});
document.addEventListener('input', e => {
  const el = e.target;
  if (el.dataset.f) S.form[el.dataset.f] = el.value;
  else if (el.dataset.t) S.task.text = el.value;
  else if (el.dataset.r) S.task.rev[el.dataset.r] = el.value;
  else if (el.id === 'seek') return;
  else return;
  save();
});
document.addEventListener('change', async e => {
  if (e.target.id === 'seek') return player.seek(e.target.value / 1000);
  if (e.target.id !== 'photo' || !e.target.files[0]) return;
  const t = S.task;
  try {
    const img = await createImageBitmap(e.target.files[0]), k = Math.min(1, 1000 / Math.max(img.width, img.height)), c = document.createElement('canvas');
    c.width = img.width * k; c.height = img.height * k;
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    t.rev.photo = c.toDataURL('image/jpeg', 0.8);
    notice = '照片加好了。'; closeSheet(); render();
  } catch { toast('这张照片打不开，换一张试试。'); }
});
document.addEventListener('keydown', e => {
  if (!$('#sheet').innerHTML) return;
  if (e.key === 'Enter' && e.target.id === 'code') return act.login();
  if (e.key === 'Escape') return closeSheet();
  if (e.key !== 'Tab') return;
  const f = [...$('#sheet').querySelectorAll('button:not(:disabled),input,textarea,summary')];
  if (e.shiftKey && (document.activeElement === f[0] || document.activeElement.id === 'mt')) { e.preventDefault(); f.at(-1).focus(); }
  else if (!e.shiftKey && document.activeElement === f.at(-1)) { e.preventDefault(); f[0].focus(); }
});
render();
connect();
