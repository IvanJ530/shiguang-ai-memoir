// 听写对比：同一段录音，本地模型和 Gemini 各听一遍
const $ = id => document.getElementById(id);
const TYPES = { 'audio/x-m4a': 'audio/mp4', 'audio/m4a': 'audio/mp4', 'audio/x-wav': 'audio/wav', 'audio/wave': 'audio/wav', 'audio/mp3': 'audio/mpeg', 'video/webm': 'audio/webm', 'application/ogg': 'audio/ogg' };
const BY_EXT = { m4a: 'audio/mp4', mp4: 'audio/mp4', wav: 'audio/wav', mp3: 'audio/mpeg', webm: 'audio/webm', ogg: 'audio/ogg' };
const msg = t => { $('msg').textContent = t; };
let result = null, rec = null;

async function call(method, path, body, type) {
  const r = await fetch('api/' + path, { method, headers: { 'X-App': '1', ...(type ? { 'Content-Type': type } : {}) }, body });
  const o = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(o.error || '网站后端没有回应。');
  return o;
}
async function list(k) {
  const { list } = await call('GET', 'recordings');
  $('pick').replaceChildren(...(list.length ? list : [null]).map(r => r
    ? new Option(`${new Date(r.at).toLocaleString('zh-CN')} · ${Math.max(1, Math.round(r.size / 1024))} KB`, r.k)
    : new Option('还没有录音，先录一段或上传', '')));
  if (k) $('pick').value = k;
  show();
}
function show() {
  const k = $('pick').value;
  $('play').hidden = !k;
  if (k) $('play').src = 'api/audio/' + k; else $('play').removeAttribute('src');
  result = null; draw();
}
async function save(blob, type) {
  type = (type || '').split(';')[0]; type = TYPES[type] || type;
  const k = 'c' + Date.now().toString(36);
  await call('PUT', 'audio/' + k, blob, type);
  await list(k); msg('录音存好了。');
}

// 只比字，不比标点、空格和大小写
const PLAIN = /[\p{L}\p{N}]/u;
function diff(ref, out) {
  const a = [...ref.toLowerCase()].filter(c => PLAIN.test(c)), all = [...out], at = all.map((c, i) => i).filter(i => PLAIN.test(all[i]));
  const n = a.length, m = at.length, D = Array.from({ length: n + 1 }, (_, i) => { const r = new Uint32Array(m + 1); r[0] = i; return r; });
  for (let j = 0; j <= m; j++) D[0][j] = j;
  const same = (i, j) => a[i - 1] === all[at[j - 1]].toLowerCase();
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) D[i][j] = Math.min(D[i - 1][j - 1] + (same(i, j) ? 0 : 1), D[i - 1][j] + 1, D[i][j - 1] + 1);
  const bad = new Set();
  for (let i = n, j = m; i || j;) {
    if (i && j && D[i][j] === D[i - 1][j - 1] + (same(i, j) ? 0 : 1)) { if (!same(i, j)) bad.add(at[j - 1]); i--; j--; }
    else if (j && D[i][j] === D[i][j - 1] + 1) bad.add(at[--j]);
    else i--;
  }
  return { n, wrong: D[n][m], bad, all };
}
function draw() {
  for (const [s, t, r] of [['ls', 'lt', result?.local], ['gs', 'gt', result?.gemini]]) {
    $(t).replaceChildren();
    if (!r) { $(s).textContent = '还没有结果'; continue; }
    if (r.error) { $(s).textContent = r.error; continue; }
    let info = `用时 ${r.seconds.toFixed(1)} 秒`;
    const ref = $('ref').value.trim();
    if (ref && [...ref].length <= 4000 && [...r.text].length <= 6000) {
      const d = diff(ref, r.text);
      if (d.n) info += ` · 原话 ${d.n} 字，错 ${d.wrong} 处（${(d.wrong / d.n * 100).toFixed(1)}%）`;
      for (const [i, c] of d.all.entries()) { if (d.bad.has(i)) { const m = document.createElement('mark'); m.textContent = c; $(t).append(m); } else $(t).append(c); }
    } else $(t).textContent = r.text || '（没有听到人说话）';
    $(s).textContent = info;
  }
}

$('pick').onchange = show;
$('ref').oninput = draw;
$('up').onclick = () => $('file').click();
$('file').onchange = async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (f) try { msg('正在上传…'); await save(f, BY_EXT[f.name.split('.').pop().toLowerCase()] || f.type); } catch (x) { msg(x.message); }
};
$('rec').onclick = async () => {
  if (rec) return rec.stop();
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
  catch { return msg('麦克风没有接通。请在浏览器里允许使用麦克风。'); }
  const parts = [], from = Date.now(), r = rec = new MediaRecorder(stream);
  const tick = setInterval(() => msg(`正在录，已经 ${Math.round((Date.now() - from) / 1000)} 秒`), 500);
  r.ondataavailable = e => e.data.size && parts.push(e.data);
  r.onstop = async () => {
    clearInterval(tick); stream.getTracks().forEach(t => t.stop()); rec = null; $('rec').textContent = '现录一段';
    try { await save(new Blob(parts, { type: r.mimeType }), r.mimeType); } catch (x) { msg(x.message); }
  };
  r.start(1000); $('rec').textContent = '录好了';
};
$('go').onclick = async () => {
  const k = $('pick').value;
  if (!k) return msg('先选一段录音。');
  $('go').disabled = true; msg('两边都在听，可能要一分钟左右…');
  try { const r = await call('POST', 'compare', JSON.stringify({ k }), 'application/json'); if ($('pick').value === k) { result = r; draw(); } msg('对比好了。'); }
  catch (x) { msg(x.message); }
  $('go').disabled = false;
};
list().catch(x => msg(x.message + ' 如果设了口令，请先在首页输入口令。'));
