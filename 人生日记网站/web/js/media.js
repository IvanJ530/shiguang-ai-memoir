// 本地后端、录音存储（IndexedDB）、播放器、语音采访
let api = null; // 没有后端时一直是 null，网站照样能用
const Backend = {
  async call(method, path, body, raw) {
    const r = await fetch('api/' + path, { method, headers: { 'X-App': '1', ...(raw ? { 'Content-Type': raw } : body ? { 'Content-Type': 'application/json' } : {}) }, body: raw ? body : body && JSON.stringify(body) });
    const o = await r.json().catch(() => ({}));
    if (r.status === 409 && path === 'state') return { conflict: true, ...o };
    if (!r.ok) throw Object.assign(new Error(o.error || '本地服务没有回应。'), { status: r.status });
    return o;
  },
  putAudio: (k, blob) => Backend.call('PUT', 'audio/' + k, blob, blob.type.split(';')[0]),
  getAudio: k => fetch('api/audio/' + k).then(r => r.ok ? r.blob() : null),
  turn: o => Backend.call('POST', 'turn', o),
  story: o => Backend.call('POST', 'story', o),
};
const DB = {
  open() {
    return this.p ||= new Promise((ok, no) => {
      const r = indexedDB.open('life-diary', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('audio');
      r.onsuccess = () => ok(r.result);
      r.onerror = () => no(r.error);
    });
  },
  async run(mode, f) {
    const db = await this.open();
    return new Promise((ok, no) => {
      const t = db.transaction('audio', mode), r = f(t.objectStore('audio'));
      t.oncomplete = () => ok(r.result);
      t.onerror = () => no(t.error);
    });
  },
  // 有本地后端时，录音也存一份到后端，别的设备才听得到
  async put(k, v) {
    let kept = false;
    try { await this.run('readwrite', s => s.put(v, k)); kept = true; } catch {}
    if (api) await api.putAudio(k, v).catch(e => { if (!kept) throw e; }); else if (!kept) throw new Error('存不下');
  },
  async get(k) {
    const v = await this.run('readonly', s => s.get(k)).catch(() => null);
    return v || (api ? api.getAudio(k) : null);
  },
  clear() { return this.run('readwrite', s => s.clear()); },
};

// 朗读文字：按句切开，方便暂停、拖动
const splitText = t => t.match(/[^。！？!?\n]+[。！？!?”"]*/g)?.map(s => s.trim()).filter(Boolean) || [];
const CHARS_PER_SEC = 4;

// 一个播放器：有录音就放录音，没有就用系统朗读
class Player {
  constructor(onChange, onEnd) { this.onChange = onChange; this.onEnd = onEnd; this.playing = false; this.pos = 0; this.token = 0; }
  async load(story) {
    this.stop();
    const token = ++this.token;
    this.clips = null; this.pos = 0;
    this.sent = splitText(story.title + '。\n' + story.text);
    this.total = this.sent.join('').length / CHARS_PER_SEC;
    if (story.audio?.length) {
      this.total = story.audio.reduce((n, c) => n + c.d, 0);
      const clips = [];
      for (const c of story.audio) {
        const blob = c.src ? null : await DB.get(c.k).catch(() => null);
        if (c.src || blob) clips.push({ d: c.d, url: c.src || URL.createObjectURL(blob) });
      }
      if (token !== this.token) return;
      if (clips.length) { this.clips = clips; this.total = clips.reduce((n, c) => n + c.d, 0); }
    }
    this.onChange();
  }
  toggle() { this.playing ? this.pause() : this.play(); }
  play() {
    if (this.pos >= this.total - 0.2) this.pos = 0;
    this.playing = true;
    this.clips ? this.playClip() : this.playSpeech();
    this.onChange();
  }
  playClip() {
    let i = 0, off = this.pos;
    while (i < this.clips.length - 1 && off >= this.clips[i].d) off -= this.clips[i++].d;
    const base = this.pos - off, a = this.el = new Audio(this.clips[i].url);
    a.ontimeupdate = () => { if (this.el === a) { this.pos = Math.min(base + a.currentTime, this.total); this.onChange(); } };
    a.onended = () => {
      if (this.el !== a) return;
      if (i + 1 < this.clips.length) { this.pos = base + this.clips[i].d; this.playClip(); } else this.finish();
    };
    a.onloadedmetadata = () => { if (off > 0) a.currentTime = off; };
    a.onerror = () => { if (this.el === a) { this.pause(); toast('这段录音放不出来。'); } };
    a.play().catch(() => { if (this.el === a) this.pause(); });
  }
  playSpeech() {
    if (!window.speechSynthesis) { this.playing = false; toast('这台设备不能朗读，请看书稿。'); return; }
    let i = 0, n = 0;
    const at = this.pos * CHARS_PER_SEC;
    while (i < this.sent.length - 1 && n + this.sent[i].length <= at) n += this.sent[i++].length;
    const run = ++this.token;
    let started = false;
    speechSynthesis.cancel();
    const next = () => {
      if (run !== this.token) return;
      if (i >= this.sent.length) return this.finish();
      const base = n, u = say(this.sent[i]);
      const t0 = () => {
        started = true;
        const from = Date.now();
        clearInterval(this.tick);
        this.tick = setInterval(() => {
          this.pos = Math.min(base / CHARS_PER_SEC + (Date.now() - from) / 1000, (base + u.text.length) / CHARS_PER_SEC);
          this.onChange();
        }, 250);
      };
      u.onstart = () => run === this.token && t0();
      u.onend = () => { if (run === this.token) { n = base + u.text.length; i++; next(); } };
      u.onerror = () => { if (run === this.token) { this.pause(); toast('这台设备没有可用的中文朗读。'); } };
      speechSynthesis.speak(u);
    };
    next();
    setTimeout(() => { if (run === this.token && !started && this.playing) { this.pause(); toast('这台设备没有可用的中文朗读。'); } }, 5000);
  }
  finish() { this.halt(); this.pos = this.total; this.onChange(); this.onEnd?.(); }
  halt() {
    this.playing = false;
    clearInterval(this.tick);
    if (this.el) { const a = this.el; this.el = null; a.pause(); }
    if (!this.clips && window.speechSynthesis) { this.token++; speechSynthesis.cancel(); }
  }
  pause() { this.halt(); this.onChange(); }
  stop() { if (this.playing) this.halt(); }
  seek(f) {
    const on = this.playing;
    this.halt();
    this.pos = f * this.total;
    on ? this.play() : this.onChange();
  }
}
function say(text) {
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'zh-CN'; u.rate = 0.9;
  const v = speechSynthesis.getVoices().find(v => /^(zh|cmn)/i.test(v.lang));
  if (v) u.voice = v;
  return u;
}

// 真实采访：录音 + 浏览器自带的语音转文字 + 停顿后追问
class Interview {
  constructor(question, ui) {
    this.ui = ui; this.turns = [{ q: question, a: '' }]; this.fu = 0;
    this.clips = []; this.jobs = []; this.sec = 0; this.muted = false; this.quiet = 0; this.spoke = 0; this.level = 0; this.canText = true;
  }
  async start() {
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    if (this.done) { this.stream.getTracks().forEach(t => t.stop()); return; }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    this.ctx = new Ctx();
    this.an = this.ctx.createAnalyser();
    this.an.fftSize = 512;
    this.ctx.createMediaStreamSource(this.stream).connect(this.an);
    this.buf = new Uint8Array(this.an.fftSize);
    this.newRec();
    if (api?.ai) this.canText = false; else this.listen();
    this.timer = setInterval(() => this.step(), 100);
    this.ask(this.turns[0].q);
  }
  newRec() {
    const parts = this.parts = [], r = this.rec = new MediaRecorder(this.stream);
    r.ondataavailable = e => e.data.size && parts.push(e.data);
    r.start(1000);
    this.from = this.sec;
  }
  // 收起正在录的这一段，存好，返回录音信息
  async cut() {
    const r = this.rec, parts = this.parts, d = Math.round((this.sec - this.from) * 10) / 10;
    await new Promise(ok => { r.onstop = ok; r.state === 'inactive' ? ok() : r.stop(); });
    if (d < 1 || this.spoke < 0.3 || !parts.length) return null; // 没有人说话的一段不留
    const clip = { k: 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), d };
    try { await DB.put(clip.k, new Blob(parts, { type: r.mimeType })); } catch { toast('录音没能保存。'); return null; }
    this.clips.push(clip);
    return clip;
  }
  // 接通 Gemini 时：听完一段，转成文字，再问下一句
  async nextTurn() {
    this.thinking = true;
    const turn = this.turns.at(-1);
    this.ui.state('记下了，我想想…', turn.q);
    const clip = await (this.cutting = this.cut());
    if (clip) turn.k = clip.k;
    if (this.done) return;
    let next = FOLLOWUPS[this.fu++ % FOLLOWUPS.length];
    if (clip) {
      const o = await (turn.job = this.hear(turn));
      if (this.done) return;
      if (o) next = o.enough && this.turns.length > 3 ? '这件事讲得很清楚了。还有想补充的吗？' : o.next || next;
    }
    this.newRec();
    this.thinking = false;
    this.turns.push({ q: next, a: '' });
    this.ask(next);
  }
  async hear(turn) {
    try {
      const at = this.turns.indexOf(turn) + 1;
      const o = await api.turn({ k: turn.k, topic: this.topic, turns: this.turns.slice(0, at).map(({ q, a }) => ({ q, a })) });
      turn.a = o.transcript.trim();
      this.ui.caption(this.turns); this.ui.note('');
      return o;
    } catch (e) { this.ui.note(e.message + '录音照常保存。'); return null; }
  }
  ask(q) {
    this.asking = true;
    if (this.rec.state === 'recording') this.rec.pause();
    this.ui.state('采访者在说，可以插话', q);
    const back = this.endAsk = () => {
      if (!this.asking || this.done) return;
      this.asking = false; this.quiet = 0; this.spoke = 0;
      clearTimeout(this.askT);
      if (this.rec.state === 'paused') this.rec.resume();
      this.ui.state('正在听您讲', q);
    };
    if (window.speechSynthesis) {
      const u = say(q);
      u.onend = u.onerror = back;
      speechSynthesis.cancel();
      speechSynthesis.speak(u);
    }
    this.askT = setTimeout(back, 1500 + q.length * 260);
  }
  listen() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { this.noText(); return; }
    const r = this.sr = new SR();
    r.lang = 'zh-CN'; r.continuous = true; r.interimResults = true;
    r.onresult = e => {
      if (this.asking || this.muted) return;
      let tail = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript.trim();
        if (e.results[i].isFinal) this.turns.at(-1).a += t + (/[。！？，,.!?]$/.test(t) ? '' : '，'); else tail += t;
      }
      this.tail = tail; this.quiet = 0;
      this.ui.caption(this.turns, tail);
    };
    r.onerror = e => { if (/not-allowed|service|network|language/.test(e.error)) this.noText(); };
    r.onend = () => { if (!this.done && this.canText) setTimeout(() => { try { if (!this.done) r.start(); } catch {} }, 300); };
    try { r.start(); } catch { this.noText(); }
  }
  noText() { this.canText = false; this.ui.note('这里不能自动转成文字，录音照常保存。'); }
  step() {
    this.an.getByteTimeDomainData(this.buf);
    let s = 0;
    for (const v of this.buf) s += (v - 128) ** 2;
    this.level = this.muted ? 0 : Math.min(1, Math.sqrt(s / this.buf.length) / 24);
    this.ui.wave(this.asking ? 0.25 : this.thinking ? 0 : this.level);
    if (this.asking || this.thinking) return;
    if (!this.muted) this.sec += 0.1;
    this.ui.time(this.sec);
    if (this.level > 0.12) { this.spoke += 0.1; this.quiet = 0; } else this.quiet += 0.1;
    if (api?.ai) {
      // 讲过几句、又停了三秒半，或者一口气讲了四分钟，就先收一段
      if (!this.muted && ((this.spoke > 1 && this.quiet > 3.5) || this.sec - this.from > 240)) this.nextTurn();
      if (this.sec > 1800) this.ui.limit();
      return;
    }
    // 讲过几句、又停了五秒，再问下一句
    if (this.spoke > 2 && this.quiet > 5 && !this.muted && this.fu < FOLLOWUPS.length) {
      this.settle();
      const q = FOLLOWUPS[this.fu++];
      this.turns.push({ q, a: '' });
      this.ask(q);
    }
    if (this.sec > 1800) this.ui.limit();
  }
  settle() { const t = this.turns.at(-1); if (this.tail) t.a += this.tail; this.tail = ''; t.a = t.a.replace(/[，,]$/, '。'); }
  mute() {
    this.muted = !this.muted;
    this.stream?.getAudioTracks().forEach(t => t.enabled = !this.muted);
    this.quiet = 0;
    return this.muted;
  }
  async finish() {
    if (this.done) return null;
    this.done = true;
    clearInterval(this.timer); clearTimeout(this.askT);
    window.speechSynthesis?.cancel();
    this.settle();
    try { this.sr?.stop(); } catch {}
    if (!this.rec) { this.stream?.getTracks().forEach(t => t.stop()); return null; }
    if (this.thinking) await this.cutting;
    else {
      const clip = await this.cut();
      if (clip) this.turns.at(-1).k = clip.k;
    }
    this.stream.getTracks().forEach(t => t.stop());
    this.ctx.close();
    if (api?.ai) {
      for (const t of this.turns) {
        if (t.job) await t.job;
        if (t.k && !t.a) await this.hear(t); // 之前没转成的，再试一次
      }
    }
    return { turns: this.turns.filter(t => t.a).map(({ q, a }) => ({ q, a })), clips: this.clips, miss: this.turns.filter(t => t.k && !t.a).map(({ q, k }) => ({ q, k })) };
  }
}
