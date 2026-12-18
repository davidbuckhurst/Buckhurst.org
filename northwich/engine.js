/* ==========================================================================
   PACEngine - a tiny 90s-style point & click adventure engine (SCUMM-ish).
   320x200 logical pixels, verb menu + inventory, A* walking, async scripting.
   Everything is plain script / no build step:  <script src="engine.js">
   ========================================================================== */
(function (global) {
  'use strict';

  const W = 320, H = 200, SH = 144;                    // logical size and scene height
  let S = 3;                                           // display scale (4 for hi-res art games)
  const FONT = "'Press Start 2P', 'Courier New', monospace";
  const CANCEL = { cancelled: true };
  const rnd = a => a[Math.floor(Math.random() * a.length)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  const DEFAULT_VERBS = [
    { id: 'walk',   label: 'Walk to' }, { id: 'pickup', label: 'Pick up' }, { id: 'open',  label: 'Open' },
    { id: 'look',   label: 'Look at' }, { id: 'talk',   label: 'Talk to' }, { id: 'close', label: 'Close' },
    { id: 'use',    label: 'Use', conn: 'with' }, { id: 'give', label: 'Give', conn: 'to' }, { id: 'push', label: 'Push' },
  ];

  const DEFAULTS = {
    look:    ["I don't see anything special.", "Nothing interesting about that."],
    pickup:  ["I can't pick that up.", "That's not coming with me.", "I don't think that's a good idea."],
    use:     ["I can't use that.", "I don't see how that would help."],
    open:    ["It doesn't open.", "That doesn't open."],
    close:   ["It doesn't close.", "That's not something I can close."],
    push:    ["Pushing it won't help.", "It doesn't budge."],
    talk:    ["It's not much of a talker.", "I don't think it wants to chat."],
    give:    ["I don't think they want that.", "No thanks, I think they'd say."],
    combine: ["That doesn't work.", "I can't see how those fit together.", "Hmm, no."],
  };

  /* ------------------------------------------------------------------------
     Audio: WebAudio blips (+ an optional chiptune loop, off by default; press M to mute)
     ------------------------------------------------------------------------ */
  const Snd = {
    ctx: null, muted: false, timer: null, step: 0,
    musicOn: false,                       // background music is switched off for now: set to true to bring the chiptune loop back
    init() {
      if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
      try { this.ctx = new (global.AudioContext || global.webkitAudioContext)(); if (this.musicOn) this.music(); } catch (e) { /* no audio */ }
    },
    tone(f, d = 0.1, type = 'square', v = 0.04, when = 0) {
      if (!this.ctx || this.muted) return;
      const t = this.ctx.currentTime + when, o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = type; o.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g); g.connect(this.ctx.destination); o.start(t); o.stop(t + d + 0.03);
    },
    sfx(name) {
      const T = (f, d, ty, v, w) => this.tone(f, d, ty, v, w);
      switch (name) {
        case 'click':   T(740, 0.04, 'square', 0.03); break;
        case 'pickup':  [523, 659, 784].forEach((f, i) => T(f, 0.09, 'square', 0.045, i * 0.07)); break;
        case 'combine': [392, 523, 659, 784, 1047].forEach((f, i) => T(f, 0.1, 'square', 0.045, i * 0.07)); break;
        case 'error':   T(140, 0.18, 'sawtooth', 0.05); T(110, 0.2, 'sawtooth', 0.05, 0.1); break;
        case 'plop':    T(300, 0.08, 'sine', 0.08); T(450, 0.06, 'sine', 0.06, 0.05); break;
        case 'thud':    T(90, 0.15, 'triangle', 0.12); break;
        case 'creak':   for (let i = 0; i < 10; i++) T(180 + i * 25 + (i % 2) * 40, 0.12, 'sawtooth', 0.025, i * 0.1); break;
        case 'win':     [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => T(f, 0.2, 'square', 0.05, i * 0.13)); break;
      }
    },
    music() {
      const mel = [0, 2, 4, 7, 9, 7, 4, 2, 0, 4, 7, 9, 12, 9, 7, 4, 2, 4, 7, 11, 9, 7, 4, 2, 0, 2, 4, 2, 0, -3, 0, null];
      const bass = [-12, -12, -5, -5, -3, -3, -5, -5];
      const hz = s => 261.63 * Math.pow(2, s / 12);
      this.timer = setInterval(() => {
        const i = this.step++;
        const m = mel[i % mel.length];
        if (m !== null) this.tone(hz(m), 0.22, 'triangle', 0.03);
        if (i % 4 === 0) this.tone(hz(bass[(i >> 2) % bass.length]), 0.5, 'sine', 0.05);
      }, 230);
    },
    toggle() { this.muted = !this.muted; },
  };

  /* ------------------------------------------------------------------------
     The Game
     ------------------------------------------------------------------------ */
  class Game {
    constructor(canvas, adv) {
      this.adv = adv; this.canvas = canvas;
      this.variantNames = adv.variants && adv.variants.length ? ['original', ...adv.variants] : [];      // art styles (V key)
      try { const v = localStorage.getItem('pac-art:' + adv.title + adv.subtitle); this.variant = v && this.variantNames.includes(v) && v !== 'original' ? v : null; } catch (e) { this.variant = null; }
      this.res = adv.resolution || 1; this.hires = this.res > 1;       // hi-res art: pictures are `resolution` times bigger than the 320-wide screen
      S = this.hires ? 4 : 3;
      canvas.width = W * S; canvas.height = H * S;
      this.ctx = canvas.getContext('2d');
      this.low = document.createElement('canvas'); this.low.width = W; this.low.height = SH;
      this.lc = this.low.getContext('2d');
      this.verbs = adv.verbs || DEFAULT_VERBS;
      this.items = adv.items || {}; Object.keys(this.items).forEach(k => this.items[k].id = k);
      this.inv = []; this.flags = {};
      const hd = adv.hero;                                   // sprite-sheet description, see loader.js
      this.hero = { name: hd.name || 'Hero', x: 0, y: 0, dir: 1, walking: false, talking: false, anim: 0, hidden: false,
                    path: null, arrive: null, alpha: 1, scaleMul: 1, rise: 0, color: hd.color || '#ffe066' };
      this.verb = 'walk'; this.first = null; this.hover = null; this.busyText = '';
      this.token = 0; this.pending = new Set(); this.tweens = [];
      this.busy = false; this.locked = false; this.lockedBy = 0; this.phase = 'idle';
      this.speech = null; this.choice = null; this.convo = null; this.emitters = []; this.parts = [];
      this.mouse = { x: 160, y: 70, in: false };
      this.fade = 0; this.fadeCol = '#000';
      this.mode = 'title'; this.t = 0; this.last = 0;
      this.sprites = {}; this.icons = {}; this.layers = {};
      this.invScroll = 0; this.showHot = false; this._dbl = false; this.lastClick = { t: 0, x: 0, y: 0 };
      this.saveKey = 'pac-save:' + (adv.title || 'game'); this._hasSave = this._readSave() !== null;
      this.setRoom(adv.start.room, adv.start.x, adv.start.y, adv.start.dir || 1, true);
      this._bind();
      if (global.document && document.fonts) { try { document.fonts.load("8px 'Press Start 2P'"); } catch (e) {} }
      requestAnimationFrame(ts => this._loop(ts));
    }

    /* ------------------------------ queries ------------------------------ */
    obj(id) { return this.room.objects.find(o => o.id === id); }
    item(id) { return this.items[id]; }
    has(id) { return this.inv.includes(id); }
    verbDef(id) { return this.verbs.find(v => v.id === id) || this.verbs[0]; }
    scaleAt(y) {
      const s = this.room.scale || [100, 0.7, 140, 1];
      return s[1] + clamp((y - s[0]) / (s[2] - s[0]), 0, 1) * (s[3] - s[1]);
    }
    sprite(key, w, h, fn) {
      let c = this.sprites[key];
      if (!c) { c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d')); this.sprites[key] = c; }
      return c;
    }
    icon(item) {
      let c = this.icons[item.id];
      if (!c) { c = document.createElement('canvas'); c.width = 16 * this.res; c.height = 16 * this.res; item.draw(c.getContext('2d')); this.icons[item.id] = c; }
      return c;
    }

    /* --------------------------- room management --------------------------- */
    setRoom(id, x, y, dir, first) {
      this.emitters = []; this.parts = [];
      this.roomId = id; this.room = this.adv.rooms[id];
      Object.assign(this.hero, { x, y, dir: dir || 1, path: null, walking: false, arrive: null });
      if (!first && this.room.onEnter) this.run(g => this.room.onEnter(g));
    }
    layer(name) {
      const key = this.roomId + ':' + name;
      if (!this.layers[key]) {
        const c = document.createElement('canvas'); c.width = W; c.height = SH;
        const fn = this.room[name]; if (fn) fn(c.getContext('2d'), this);
        this.layers[key] = c;
      }
      return this.layers[key];
    }

    /* ----------------------- pathfinding (A* on 4px grid) ----------------------- */
    findPath(sx, sy, tx, ty) {
      const room = this.room, C = 4, gw = (W / C) | 0, gh = (SH / C) | 0;
      const wk = (x, y) => room.walkable(x, y, this);
      const ok = (cx, cy) => cx >= 0 && cy >= 0 && cx < gw && cy < gh && wk(cx * C + C / 2, cy * C + C / 2);
      const near = (px, py) => {
        const cx = clamp((px / C) | 0, 0, gw - 1), cy = clamp((py / C) | 0, 0, gh - 1);
        if (ok(cx, cy)) return [cx, cy];
        for (let r = 1; r < 45; r++) {
          let best = null, bd = 1e9;
          for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
            if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
            if (!ok(cx + i, cy + j)) continue;
            const d = i * i + j * j; if (d < bd) { bd = d; best = [cx + i, cy + j]; }
          }
          if (best) return best;
        }
        return null;
      };
      const s = near(sx, sy), t = near(tx, ty);
      if (!s || !t) return [];
      const exact = wk(tx, ty);
      const los = (a, b) => {
        const d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(d / 2));
        for (let i = 1; i <= n; i++) if (!wk(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n)) return false;
        return true;
      };
      if (s[0] === t[0] && s[1] === t[1]) return exact ? [[tx, ty]] : [[t[0] * C + 2, t[1] * C + 2]];
      const N = gw * gh, gs = new Float32Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
      const idx = (x, y) => y * gw + x, h = (x, y) => { const dx = Math.abs(x - t[0]), dy = Math.abs(y - t[1]); return Math.max(dx, dy) + 0.414 * Math.min(dx, dy); };
      const open = [idx(s[0], s[1])]; gs[open[0]] = 0;
      const fs = new Float32Array(N).fill(Infinity); fs[open[0]] = h(s[0], s[1]);
      let found = false;
      while (open.length) {
        let bi = 0; for (let i = 1; i < open.length; i++) if (fs[open[i]] < fs[open[bi]]) bi = i;
        const cur = open.splice(bi, 1)[0]; if (closed[cur]) continue; closed[cur] = 1;
        const cx = cur % gw, cy = (cur / gw) | 0;
        if (cx === t[0] && cy === t[1]) { found = true; break; }
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const nx = cx + dx, ny = cy + dy;
          if (!ok(nx, ny)) continue;
          if (dx && dy && (!ok(cx + dx, cy) || !ok(cx, cy + dy))) continue;
          const ni = idx(nx, ny); if (closed[ni]) continue;
          const ng = gs[cur] + (dx && dy ? 1.414 : 1);
          if (ng < gs[ni]) { gs[ni] = ng; from[ni] = cur; fs[ni] = ng + h(nx, ny); open.push(ni); }
        }
      }
      if (!found) return [];
      const cells = []; for (let c = idx(t[0], t[1]); c !== -1; c = from[c]) cells.push([(c % gw) * C + C / 2, ((c / gw) | 0) * C + C / 2]);
      cells.reverse(); cells[0] = [sx, sy];
      if (exact) cells[cells.length - 1] = [tx, ty];
      const out = [cells[0]]; let i = 0;
      while (i < cells.length - 1) { let j = cells.length - 1; while (j > i + 1 && !los(cells[i], cells[j])) j--; out.push(cells[j]); i = j; }
      out.shift(); return out;
    }

    /* ------------------------- async script primitives ------------------------- */
    _wait(register) {
      const tok = this.token;
      return new Promise(res => {
        let cleanup = null, fin = false;
        const done = () => { if (fin) return; fin = true; this.pending.delete(done); if (cleanup) cleanup(); res(); };
        this.pending.add(done);
        cleanup = register(done);
        if (fin && cleanup) cleanup();
      }).then(() => { if (tok !== this.token) throw CANCEL; });
    }
    cancelPending() { [...this.pending].forEach(d => d()); }
    wait(ms) { return this._wait(done => { const id = setTimeout(done, ms); return () => clearTimeout(id); }); }
    tween(ms, fn) {
      return this._wait(done => {
        const tw = { t: 0, dur: Math.max(1, ms), fn, done }; this.tweens.push(tw);
        return () => { const i = this.tweens.indexOf(tw); if (i >= 0) this.tweens.splice(i, 1); };
      });
    }
    say(text, who) {
      who = who || this.hero;
      return this._wait(done => {
        const sp = { who, text, t: 0, dur: Math.max(1200, text.length * 55 + 600), done };
        this.speech = sp; who.talking = true;
        return () => { if (this.speech === sp) this.speech = null; who.talking = false; };
      });
    }
    skipSpeech() { if (this.speech) this.speech.done(); }
    walkTo(x, y) {
      const h = this.hero, path = this.findPath(h.x, h.y, x, y);
      if (!path.length) return Promise.resolve();
      return this._wait(done => {
        h.path = path; h.arrive = done;
        return () => { h.path = null; h.walking = false; h.arrive = null; };
      });
    }
    async walkToObj(o) {
      let w = typeof o.walk === 'function' ? o.walk(this, o) : o.walk;
      if (!w) w = [o.x, clamp(o.y + 4, 104, 136)];
      if (!o._exit) {                                         // beside it, on the side the hero comes from, not on top of it
        const cx = o.x + (o.hit ? o.hit[0] + o.hit[2] / 2 : 0), half = o.hit ? o.hit[2] / 2 : o._sp ? o._sp.fw / 2 : 10;
        const gap = Math.min(24, (half + 14) / 2), side = this.hero.x < cx ? -1 : 1;
        w = [clamp(cx + side * gap, 10, 310), w[1]];
      }
      await this.walkTo(w[0], w[1]);
      const fc = o.face;
      this.hero.dir = fc === 'l' ? -1 : fc === 'r' ? 1 : (o.x + (o.hit ? o.hit[0] + o.hit[2] / 2 : 0) >= this.hero.x ? 1 : -1);
    }
    face(dir) { this.hero.dir = dir; }
    moveObj(o, x, y, speed = 40) {
      const x0 = o.x, y0 = o.y, d = Math.hypot(x - x0, y - y0);
      if (x !== x0) o.dir = x > x0 ? 1 : -1;
      o.moving = true;
      return this.tween(Math.max(50, d / speed * 1000), k => { o.x = x0 + (x - x0) * k; o.y = y0 + (y - y0) * k; if (k >= 1) o.moving = false; });
    }
    fadeTo(a, ms = 600, col) {
      if (col) this.fadeCol = col;
      const a0 = this.fade; return this.tween(ms, k => { this.fade = a0 + (a - a0) * k; });
    }
    async choose(opts) {
      const box = { i: 0 };
      await this._wait(done => { this.choice = { opts, scroll: 0, pick: i => { box.i = i; box.scroll = this.choice.scroll | 0; done(); } }; return () => { this.choice = null; }; });
      if (this.convo) this.convo.shown = { opts, scroll: box.scroll, picked: box.i };   // keep the menu on screen while they talk
      return box.i;
    }
    give(id) { if (!this.has(id)) this.inv.push(id); this._fixScroll(); Snd.sfx('pickup'); }
    remove(id) { this.inv = this.inv.filter(i => i !== id); this._fixScroll(); }
    _fixScroll() { this.invScroll = clamp(this.invScroll, 0, Math.max(0, Math.ceil(this.inv.length / 6) - 2)); }
    lock() { this.locked = true; this.lockedBy = this.token; }
    unlock() { this.locked = false; this.lockedBy = 0; }
    sfx(n) { Snd.sfx(n); }
    end(lines) { this.clearSave(); this.mode = 'end'; this.endLines = lines; this.endT = 0; this.speech = null; this.choice = null; this.convo = null; }

    /* run a script, cancelling anything in progress */
    async run(fn, o = {}) {
      const tok = ++this.token; this.cancelPending();
      this.hero.run = !!this._dbl; this._dbl = false;
      this.busy = true; this.phase = o.phase || 'approach';
      if (o.lock) { this.locked = true; this.lockedBy = tok; }
      try { await fn(this); } catch (e) { if (e !== CANCEL) console.error(e); }
      finally {
        if (this.lockedBy === tok) { this.locked = false; this.lockedBy = 0; }
        if (tok === this.token) { this.busy = false; this.busyText = ''; this.phase = 'idle'; this.hero.talking = false; this._autosave(); }
      }
    }

    /* ---- hints: the next hint whose condition holds ---- */
    hint() {
      if (this.mode !== 'play' || this.locked || this.choice || (this.busy && this.phase === 'do')) return;
      const h = (this.adv.hints || []).find(x => x.when(this));
      this.run(g => (h ? h.run(g) : g.say("I'm not sure what to try next."))); this.busyText = 'Think';
    }

    /* ---- saving: progress is stored in the browser after every action ---- */
    _snapshot() {
      const objs = {};
      for (const rm of Object.values(this.adv.rooms)) for (const o of rm.objects) {
        const st = { x: o.x, y: o.y }; if (o.hidden) st.hidden = 1; if (o.alpha !== undefined) st.alpha = o.alpha; if (o.dir) st.dir = o.dir;
        if (o._sprites && o._sp) { const k = Object.keys(o._sprites).find(n => o._sprites[n] === o._sp); if (k) st.sprite = k; }
        objs[o.id] = st;
      }
      return { v: 1, room: this.roomId, hero: { x: this.hero.x, y: this.hero.y, dir: this.hero.dir }, flags: this.flags, inv: this.inv, objs };
    }
    _readSave() { try { return localStorage.getItem(this.saveKey); } catch (e) { return null; } }
    _autosave() { if (this.mode !== 'play' || this.locked || this.choice) return; try { localStorage.setItem(this.saveKey, JSON.stringify(this._snapshot())); this._hasSave = true; } catch (e) { /* storage unavailable */ } }
    clearSave() { try { localStorage.removeItem(this.saveKey); } catch (e) { /* ignore */ } this._hasSave = false; }
    load() {
      try {
        const s = JSON.parse(this._readSave()); if (!s || s.v !== 1) return false;
        this.flags = s.flags || {}; this.inv = (s.inv || []).filter(id => this.items[id]); this._fixScroll();
        for (const rm of Object.values(this.adv.rooms)) for (const o of rm.objects) {
          const st = s.objs && s.objs[o.id]; if (!st) continue;
          o.hidden = !!st.hidden; o.x = st.x; o.y = st.y; if (st.alpha !== undefined) o.alpha = st.alpha; if (st.dir) o.dir = st.dir;
          if (st.sprite && o._sprites && o._sprites[st.sprite]) { o._sp = o._sprites[st.sprite]; o._t0 = o._sp.loop === false ? this.t - 1e3 : this.t; if (!o._area) o.hit = [-o._sp.fw / 2, -o._sp.fh, o._sp.fw, o._sp.fh]; }
        }
        this.setRoom(s.room, s.hero.x, s.hero.y, s.hero.dir, true); this.fade = 0; return true;
      } catch (e) { return false; }
    }

    /* --------------------------- verb dispatch --------------------------- */
    async _handle(h, ...args) {
      if (typeof h === 'string') return this.say(h);
      if (Array.isArray(h)) { for (const s of h) await this.say(s); return; }
      return h(this, ...args);
    }
    async perform(verb, a, b) {
      const g = this;
      const tgt = b ? (b.kind === 'obj' ? b.ref : null) : (a.kind === 'obj' ? a.ref : null);
      if (tgt && !(verb === 'look' && tgt.near === false)) await g.walkToObj(tgt);
      g.phase = 'do';
      const A = a.ref, B = b && b.ref;
      if (verb === 'walk') { const h = A.on && A.on.walk; if (h) return g._handle(h, A); return; }   // exits use this
      if (verb === 'use' && b) {
        if (B.useWith && B.useWith[A.id]) return g._handle(B.useWith[A.id], B, A);
        if (A.useWith && A.useWith[B.id]) return g._handle(A.useWith[B.id], A, B);
        if (b.kind === 'item') for (const cb of g.adv.combos || [])
          if ((cb.a === A.id && cb.b === B.id) || (cb.a === B.id && cb.b === A.id)) return g._handle(cb.run);
        Snd.sfx('error');
        return g.say(A === B ? "I can't use something on itself." : rnd(DEFAULTS.combine));
      }
      if (verb === 'give' && b) {
        if (b.kind === 'item') return g.say("I can't give that to an item.");
        if (B.give && B.give[A.id]) return g._handle(B.give[A.id], B, A);
        return g.say(B.giveDefault || `${B.name} doesn't seem interested.`);
      }
      if (verb === 'pickup' && a.kind === 'item') return g.say("I've already got it.");
      const h = A.on && A.on[verb];
      if (h) return g._handle(h, A);
      if (verb === 'look' && A.look) return g._handle(A.look, A);
      return g.say(rnd(DEFAULTS[verb] || DEFAULTS.use));
    }
    act(verb, a, b) {
      const v = this.verbDef(verb);
      let txt = v.label + ' ' + a.ref.name;
      if (b) txt += ' ' + (v.conn || 'with') + ' ' + b.ref.name;
      this.verb = 'walk'; this.first = null;
      this.run(g => g.perform(verb, a, b)); this.busyText = txt;
    }
    clickTarget(t, button) {
      if (button === 2) {
        this.first = null;
        return this.act(t.ref.rightVerb || 'look', t);
      }
      let verb = this.verb;
      if (this.first) {
        if (t.ref === this.first.ref) { this.first = null; return; }
        return this.act(verb, this.first, t);
      }
      if (t.kind === 'item' && verb === 'walk') verb = 'look';
      if ((verb === 'use' || verb === 'give') && t.kind === 'item') { this.first = t; return; }
      if (verb === 'give') { this.run(g => g.say("I need to give them something first.")); return; }
      this.act(verb, t);
    }

    /* ------------------------------ input ------------------------------ */
    _bind() {
      const cv = this.canvas;
      const pos = e => { const r = cv.getBoundingClientRect(); this.mouse.x = (e.clientX - r.left) * W / r.width; this.mouse.y = (e.clientY - r.top) * H / r.height; this.mouse.in = true; cv.style.cursor = 'none'; };
      const away = () => { this.mouse.in = false; cv.style.cursor = ''; };     // give the real pointer back whenever our crosshair can't be trusted
      cv.addEventListener('pointermove', pos);
      cv.addEventListener('pointerleave', away);
      global.addEventListener('blur', away);
      document.addEventListener('visibilitychange', away);
      cv.addEventListener('contextmenu', e => e.preventDefault());
      cv.addEventListener('pointerdown', e => {
        e.preventDefault(); pos(e); this._computeHover();
        const now = performance.now(), L = this.lastClick;
        this._dbl = e.button === 0 && now - L.t < 350 && Math.hypot(this.mouse.x - L.x, this.mouse.y - L.y) < 10;     // double-click = run
        this.lastClick = { t: now, x: this.mouse.x, y: this.mouse.y };
        this._click(e.button === 2 ? 2 : 0); this._dbl = false;
      });
      cv.addEventListener('wheel', e => {
        if (this.choice) { e.preventDefault(); this.choice.scroll = clamp((this.choice.scroll | 0) + (e.deltaY > 0 ? 1 : -1), 0, this.choice.opts.length - 1); }
        else if (this.mode === 'play' && this.mouse.y >= SH && this.inv.length > 12) { e.preventDefault(); this.invScroll += e.deltaY > 0 ? 1 : -1; this._fixScroll(); }
      }, { passive: false });
      global.addEventListener('keyup', e => { if (e.key === 'Tab') this.showHot = false; });
      global.addEventListener('blur', () => { this.showHot = false; });
      global.addEventListener('keydown', e => {
        if (e.key === 'm' || e.key === 'M') Snd.toggle();
        if ((e.key === 'v' || e.key === 'V') && this.variantNames.length > 1 && !e.ctrlKey && !e.metaKey) {          // cycle the art style
          const i = (this.variantNames.indexOf(this.variant || 'original') + 1) % this.variantNames.length, n = this.variantNames[i];
          this.variant = n === 'original' ? null : n; this.toast = { text: 'ART: ' + n.toUpperCase(), t: 1.8 };
          try { localStorage.setItem('pac-art:' + this.adv.title + this.adv.subtitle, n); } catch (er) { /* private mode */ }
        }
        if (this.mode === 'title' && (e.key === 'c' || e.key === 'C') && this._hasSave) { Snd.init(); Snd.sfx('click'); this.mode = 'play'; if (!this.load()) { this.clearSave(); this.mode = 'title'; } return; }
        if (this.mode !== 'play') return;
        if (e.key === 'Tab') { e.preventDefault(); this.showHot = !(this.mode === 'play' && this.hero.hidden); }
        if (e.key === 'h' || e.key === 'H') this.hint();
        if (e.key === 'Escape') { this.first = null; this.verb = 'walk'; }
        if (e.key === ' ') { e.preventDefault(); this.skipSpeech(); }
        const n = parseInt(e.key, 10);
        if (n >= 1 && n <= this.verbs.length && !this.locked && !(this.busy && this.phase === 'do')) { this.verb = this.verbs[n - 1].id; this.first = null; }
      });
    }
    verbRect(i) { return [3 + (i % 3) * 46, 155 + ((i / 3) | 0) * 14, 46, 13]; }
    slotRect(i) { return [144 + (i % 6) * 28, 155 + ((i / 6) | 0) * 21, 27, 20]; }
    objAt(x, y) {
      const list = this.room.objects.filter(o => !o.hidden && o.hit).sort((a, b) => (b.sortY ?? b.y) - (a.sortY ?? a.y));
      for (const o of list) {
        const [dx, dy, w, h] = o.hit, rx = o.x + dx, ry = o.y + dy;
        if (x >= rx && x < rx + w && y >= ry && y < ry + h) return o;
      }
      return null;
    }
    _computeHover() {
      const m = this.mouse; this.hover = null;
      if (this.mode === 'play' && this.hero.hidden && !this.choice) return;     // nothing is hoverable or clickable until the hero has appeared
      if (!m.in || this.mode !== 'play') return;
      if (this.convo && !this.choice) return;
      if (this.choice) {
        const lay = this._choiceLayout();
        if (m.x >= 304 && m.y >= 146) {
          if (m.y < 172 && lay.start > 0) this.hover = { kind: 'scroll', dir: -1 };
          else if (m.y >= 172 && lay.more) this.hover = { kind: 'scroll', dir: 1 };
          return;
        }
        for (const it of lay.items) if (m.y >= it.y - 1 && m.y < it.y + it.h + 1) { this.hover = { kind: 'choice', i: it.i }; break; }
        return;
      }
      if (m.y < SH) { const o = this.objAt(m.x, m.y); if (o) this.hover = { kind: 'obj', ref: o }; return; }
      const inR = (r) => m.x >= r[0] && m.x < r[0] + r[2] && m.y >= r[1] && m.y < r[1] + r[3];
      for (let i = 0; i < this.verbs.length; i++) if (inR(this.verbRect(i))) { this.hover = { kind: 'verb', ref: this.verbs[i] }; return; }
      if (this.inv.length > 12 && m.x >= 312) {
        const more = Math.ceil(this.inv.length / 6) - 2 > this.invScroll;
        if (m.y < 176 && this.invScroll > 0) this.hover = { kind: 'invscroll', dir: -1 }; else if (m.y >= 176 && more) this.hover = { kind: 'invscroll', dir: 1 };
        return;
      }
      for (let i = 0; i < 12; i++) { const id = this.inv[this.invScroll * 6 + i]; if (id && inR(this.slotRect(i))) { this.hover = { kind: 'item', ref: this.items[id] }; return; } }
    }
    _click(button) {
      Snd.init();
      if (this.mode === 'title') { Snd.sfx('click'); this.clearSave(); this.mode = 'play'; this.run(g => g.adv.intro ? g.adv.intro(g) : null, { lock: true, phase: 'script' }); return; }
      if (this.mode === 'end') { if (this.endT > 2) location.reload(); return; }
      if (this.speech) { this.skipSpeech(); return; }
      if (this.choice) {
        const h = this.hover;
        if (h && h.kind === 'choice') { Snd.sfx('click'); this.choice.pick(h.i); }
        else if (h && h.kind === 'scroll') { Snd.sfx('click'); this.choice.scroll = clamp((this.choice.scroll | 0) + h.dir, 0, this.choice.opts.length - 1); }
        return;
      }
      if (this.locked || this.convo) return;
      if (this.busy && this.phase === 'do') return;
      const h = this.hover;
      if (h && h.kind === 'invscroll') { Snd.sfx('click'); this.invScroll += h.dir; this._fixScroll(); return; }
      if (h && h.kind === 'verb') { if (button === 0) { Snd.sfx('click'); this.verb = h.ref.id; this.first = null; } return; }
      if (h && (h.kind === 'obj' || h.kind === 'item')) { Snd.sfx('click'); return this.clickTarget(h, button); }
      if (this.mouse.y < SH && button === 0) {
        this.first = null; this.verb = 'walk';
        const x = this.mouse.x, y = this.mouse.y;
        this.run(g => g.walkTo(x, y));
      }
    }

    /* ------------------------------ update ------------------------------ */
    _loop(ts) {
      const dt = Math.min(0.05, (ts - this.last) / 1000 || 0.016); this.last = ts;
      this.update(dt); this.draw();
      requestAnimationFrame(t => this._loop(t));
    }
    update(dt) {
      this.t += dt;
      if (this.toast && (this.toast.t -= dt) <= 0) this.toast = null;
      if (this.mode === 'end') this.endT += dt;
      for (const tw of [...this.tweens]) {
        tw.t += dt * 1000; const k = Math.min(1, tw.t / tw.dur); tw.fn(k);
        if (k >= 1) tw.done();
      }
      this._updateFx(dt);
      const h = this.hero;
      if (h.path && h.path.length) {
        const [tx, ty] = h.path[0], dx = tx - h.x, dy = ty - h.y, dist = Math.hypot(dx, dy);
        const step = (this.adv.speed || 95) * this.scaleAt(h.y) * dt * (h.run ? 2.3 : 1);
        h.walking = true; h.anim += dt * (h.run ? 1.7 : 1);
        if (dist <= step) {
          h.x = tx; h.y = ty; h.path.shift();
          if (!h.path.length) { const a = h.arrive; h.path = null; h.walking = false; h.arrive = null; if (a) a(); }
        } else {
          h.x += dx / dist * step; h.y += dy / dist * step;
          if (Math.abs(dx) > 0.2) h.dir = dx > 0 ? 1 : -1;
        }
      }
      if (this.speech) { this.speech.t += dt * 1000; if (this.speech.t >= this.speech.dur) this.speech.done(); }
      this._computeHover();
    }

    /* ------------------------------ drawing ------------------------------ */
    txt(c, s, x, y, col, o = {}) {
      c.save(); c.scale(S, S);
      c.font = `${o.size || 6}px ${FONT}`; c.textAlign = o.align || 'left'; c.textBaseline = 'alphabetic';
      if (o.outline !== false) { c.lineWidth = o.lw || 2; c.strokeStyle = o.outline || '#000'; c.lineJoin = 'round'; c.strokeText(s, x, y); }
      c.fillStyle = col; c.fillText(s, x, y); c.restore();
    }
    wrap(c, text, maxW, size) {
      c.save(); c.font = `${size}px ${FONT}`;
      const words = text.split(' '), lines = []; let cur = '';
      for (const w of words) {
        const t = cur ? cur + ' ' + w : w;
        if (c.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t;
      }
      if (cur) lines.push(cur);
      const widest = Math.max(...lines.map(l => c.measureText(l).width));
      c.restore(); return { lines, widest };
    }
    draw() {
      const c = this.ctx;
      c.imageSmoothingEnabled = this.hires; if (this.hires) c.imageSmoothingQuality = 'high'; this.lc.imageSmoothingEnabled = false;
      c.fillStyle = '#000'; c.fillRect(0, 0, W * S, H * S);
      const hv = !this.hires && this.mode !== 'end' && this.room && this.room.hiresVariant && this.room.hiresVariant(this);
      if (hv) { c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; c.drawImage(hv, 0, 0, W * S, SH * S); c.imageSmoothingEnabled = false; }   // hi-res art variant behind the low-res sprites
      if (this.mode === 'end') return this._drawEnd(c);
      if (this.hires) { c.save(); c.beginPath(); c.rect(0, 0, W * S, SH * S); c.clip(); c.scale(S, S); this._drawScene(c); c.restore(); }   // smooth hi-res scene, drawn straight to the screen
      else { this._drawScene(this.lc); c.drawImage(this.low, 0, 0, W * S, SH * S); }
      if (this.showHot && this.mode === 'play') this._drawHotspots(c);
      if (this.mode === 'play') this._drawSpeech(c);
      if (this.fade > 0) { c.globalAlpha = this.fade; c.fillStyle = this.fadeCol; c.fillRect(0, 0, W * S, SH * S); c.globalAlpha = 1; }
      if (this.mode === 'title') this._drawTitle(c); else this._drawPanel(c);
      if (this.toast) this.txt(c, this.toast.text, 160, 10, '#ffffff', { size: 6, align: 'center', lw: 3 });
      this._drawCursor(c);
    }
    _drawScene(c) {
      const room = this.room;
      if (!this.hires) c.clearRect(0, 0, W, SH);
      if (room.drawSky) c.drawImage(this.layer('drawSky'), 0, 0);
      if (room.fx) room.fx(c, this, this.t);
      if (room.drawBg) c.drawImage(this.layer('drawBg'), 0, 0);
      const list = room.objects.filter(o => !o.hidden && o.draw).map(o => ({ s: o.sortY ?? o.y, f: () => o.draw(c, this, o, this.t) }));
      list.push({ s: this.hero.y, f: () => this._drawHero(c) });
      list.sort((a, b) => a.s - b.s).forEach(d => d.f());
      this._drawFx(c);
      if (room.drawFg) room.drawFg(c, this, this.t);
    }
    /* ---- little particle effects (salt rising from a hole, dust...): `emit(...)` starts an emitter, it plays on its own ---- */
    emit(o) { this.emitters.push({ x: o.x, y: o.y, rx: o.rx ?? 8, ms: o.ms ?? 2000, rate: o.rate ?? 40, rise: o.rise ?? 34, colors: o.colors || ['#f4f0e4', '#d8e4ec', '#ffffff', '#c9d6e0'], t: 0, acc: 0 }); }
    _updateFx(dt) {
      if (this.mode === 'play') for (const a of (this.room && this.room.ambient) || []) {                      // occasional ambient puffs
        a._t = (a._t === undefined ? a.every[0] * Math.random() : a._t) - dt;
        if (a._t <= 0) { a._t = a.every[0] + Math.random() * (a.every[1] - a.every[0]); if (!a.when || a.when(this)) this.emit({ x: a.at[0], y: a.at[1], rx: a.spread, ms: a.ms, rate: a.rate, rise: a.rise, colors: a.colors }); }
      }
      for (const e of this.emitters) {
        e.t += dt * 1000; e.acc += e.rate * dt;
        const fade = e.t > e.ms * 0.7 ? Math.max(0, 1 - (e.t - e.ms * 0.7) / (e.ms * 0.3)) : 1;      // thin out at the end
        while (e.acc >= 1) { e.acc -= 1; if (Math.random() > fade) continue;
          this.parts.push({ x: e.x + (Math.random() * 2 - 1) * e.rx, y: e.y + (Math.random() * 2 - 1) * 1.5, vx: (Math.random() - 0.5) * 8, vy: -(e.rise * (0.45 + Math.random() * 0.8)), life: 0.9 + Math.random() * 1.4, age: 0, c: e.colors[(Math.random() * e.colors.length) | 0], big: Math.random() < 0.3 }); }
      }
      this.emitters = this.emitters.filter(e => e.t < e.ms);
      for (const p of this.parts) { p.age += dt; p.x += p.vx * dt + Math.sin((p.age + p.y) * 5) * 4 * dt; p.y += p.vy * dt; p.vy *= (1 - 0.6 * dt); }
      this.parts = this.parts.filter(p => p.age < p.life);
    }
    _drawFx(c) {
      if (!this.parts.length) return;
      c.save();
      for (const p of this.parts) {
        const k = p.age / p.life, tw = (Math.floor((p.age + p.x) * 12) % 3 === 0) ? 0.55 : 1; c.globalAlpha = Math.max(0, (k > 0.6 ? 1 - (k - 0.6) / 0.4 : 1) * tw);
        c.fillStyle = p.c; const sz = p.big ? 2 : 1; c.fillRect(Math.round(p.x) * (this.hires ? 1 : 1), Math.round(p.y), sz, sz);
      }
      c.restore();
    }
    _drawHero(c) {
      const h = this.hero, hd = this.adv.hero; if (h.hidden) return;
      const s = this.scaleAt(h.y) * h.scaleMul;
      const frame = h.walking ? hd.walk[Math.floor(h.anim * hd.fps) % hd.walk.length]
                              : (h.talking ? (Array.isArray(hd.talk) ? hd.talk[Math.floor(this.t * 7) % hd.talk.length] : Math.floor(this.t * 9) % 2 === 0 ? hd.talk : hd.idle) : hd.idle);
      const hi = this.hires, R = hi ? (v => v) : Math.round, sw = hd.sw || hd.fw, sh = hd.sh || hd.fh;
      const vis = 1 - (h.rise || 0), w = R(hd.fw * s), hh = R(hd.fh * s * vis), dy = R(h.y - hh - (h.lift || 0));                 // `rise` clips the hero's lower part: climbing out of the ground
      c.save(); c.globalAlpha = h.alpha;
      if (hi) { c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.ellipse(h.x, h.y, 7 * s, 1.9 * s, 0, 0, Math.PI * 2); c.fill(); }
      else { c.fillStyle = 'rgba(0,0,0,0.25)'; for (let j = -2; j <= 2; j++) { const hw = Math.round(7 * s * Math.sqrt(1 - (j * j) / 6.25)); c.fillRect(Math.round(h.x) - hw, Math.round(h.y) + j, hw * 2 + 1, 1); } }
      if (h.dir < 0) { c.translate(R(h.x), 0); c.scale(-1, 1); c.drawImage(hd.img, frame * sw, 0, sw, sh * vis, -R(w / 2), dy, w, hh); }
      else c.drawImage(hd.img, frame * sw, 0, sw, sh * vis, R(h.x) - R(w / 2), dy, w, hh);
      c.restore();
    }
    /* hold Tab: outline everything you can interact with, label it (staggered so labels never overlap) and mark the exits */
    _drawHotspots(c) {
      const pulse = 0.55 + 0.35 * Math.sin(this.t * 7), placed = [], size = 5;
      c.save(); c.lineWidth = Math.max(1, S * 0.5);
      c.font = `${size}px ${FONT}`;
      const label = (text, cx, cy, align, col) => {                       // cx,cy in screen units; avoids earlier labels
        const w = c.measureText(text).width + 3; let x0 = align === 'center' ? cx - w / 2 : align === 'left' ? cx : cx - w;
        x0 = clamp(x0, 1, W - w - 1);
        for (let k = 0; k < 8; k++) {
          const y0 = cy - 6 - k * 7, rect = [x0, y0, w, 7];
          if (y0 < 1 || placed.some(p => rect[0] < p[0] + p[2] && p[0] < rect[0] + rect[2] && rect[1] < p[1] + p[3] && p[1] < rect[1] + rect[3])) continue;
          placed.push(rect); c.fillStyle = 'rgba(8,4,20,0.72)'; c.fillRect(x0 * S, y0 * S, w * S, 7 * S);
          this.txt(c, text, x0 + 1.5, y0 + 5.8, col, { size, outline: false }); return;
        }
      };
      for (const o of this.room.objects) {
        if (o.hidden || !o.hit) continue;
        const [dx, dy, w, h] = o.hit, x = o.x + dx, y = o.y + dy;
        if (o._exit) {
          const left = x < 160;
          c.strokeStyle = `rgba(120,255,160,${pulse})`; c.strokeRect(x * S, y * S, w * S, h * S);
          label(left ? '< ' + o.name : o.name + ' >', left ? x + 1 : x + w - 1, y + h / 2 + 3, left ? 'left' : 'right', '#8dffb0'); continue;
        }
        if (!o.draw && w * h > 1500) continue;                                    // big scenery isn't highlighted
        c.strokeStyle = `rgba(255,235,90,${pulse})`; c.strokeRect(x * S, y * S, w * S, h * S);
        label(o.name, x + w / 2, y, 'center', '#ffe85a');
      }
      c.restore();
    }
    _drawSpeech(c) {
      const sp = this.speech; if (!sp) return;
      const who = sp.who, size = 7;
      let ax, ay;
      if (who === this.hero) { ax = who.x; ay = who.y - this.adv.hero.fh * this.scaleAt(who.y) * who.scaleMul - 3; }
      else { ax = who.x + (who.head ? who.head[0] : 0); ay = who.y + (who.head ? who.head[1] : -40); }
      const { lines, widest } = this.wrap(c, sp.text, 150, size), lh = 10;
      const cx = clamp(ax, widest / 2 + 6, W - widest / 2 - 6);
      const y0 = Math.max(lh + 3, ay - 12 - (lines.length - 1) * lh);
      // a soft dark panel behind the words so they stay readable over busy backgrounds
      const bx = cx - widest / 2 - 4, by = y0 - size - 1, bw = widest + 8, bh = (lines.length - 1) * lh + size + 7;
      c.save(); c.fillStyle = 'rgba(10,6,24,0.78)';
      if (c.roundRect) { c.beginPath(); c.roundRect(bx * S, by * S, bw * S, bh * S, 2 * S); c.fill(); } else c.fillRect(bx * S, by * S, bw * S, bh * S);
      const tx = Math.round(clamp(ax, bx + 8, bx + bw - 8));                   // a little tail pointing down at the speaker
      for (let t = 0; t < 6; t++) { const w = 11 - 2 * t; c.fillRect((tx - (w >> 1)) * S, (by + bh + t) * S, w * S, S); }
      c.restore();
      lines.forEach((l, i) => this.txt(c, l, cx, y0 + i * lh, who.color || '#fff', { size, align: 'center', lw: 3 }));
    }
    _sentence() {
      if (this.busyText) return this.busyText;
      const v = this.verbDef(this.verb), h = this.hover;
      const hn = h && (h.kind === 'obj' || h.kind === 'item') ? h.ref.name : '';
      if (this.first) {
        let s = v.label + ' ' + this.first.ref.name + ' ' + (v.conn || 'with');
        if (hn && h.ref !== this.first.ref) s += ' ' + hn;
        return s;
      }
      if (hn) return (h.kind === 'item' && this.verb === 'walk' ? 'Look at' : v.label) + ' ' + hn;
      return v.label;
    }
    /* Lays the conversation options out in the panel: word-wrapped, shrinking the font if that helps,
       and scrolling (wheel or arrows) if there are still too many lines to fit. */
    _choiceLayout(ch = this.choice) {
      const c = this.ctx, key = (ch.scroll | 0) + '|' + ch.opts.join('\u0001');
      if (ch._key === key) return ch._lay;
      const TOP = 147, BOT = 199, GAP = 1, MAXW = 292;
      let size = 6, lh = 8, wrapped;
      for (const [sz, l] of [[6, 8], [5, 7]]) {
        size = sz; lh = l; wrapped = ch.opts.map(o => this.wrap(c, o, MAXW - 2 * sz, sz).lines);
        if (wrapped.reduce((t, w) => t + w.length * lh + GAP, 0) <= BOT - TOP + GAP) break;
      }
      const start = clamp(ch.scroll | 0, 0, ch.opts.length - 1), items = []; let y = TOP, i = start;
      for (; i < ch.opts.length; i++) {
        const h = wrapped[i].length * lh;
        if (y + h > BOT && items.length) break;
        items.push({ i, lines: wrapped[i], y, h }); y += h + GAP;
      }
      return (ch._key = key, ch._lay = { size, lh, items, start, more: i < ch.opts.length });
    }
    _drawPanel(c) {
      c.fillStyle = '#000'; c.fillRect(0, SH * S, W * S, (H - SH) * S);
      c.fillStyle = '#2a1a44'; c.fillRect(0, SH * S, W * S, S);
      const frozen = !this.choice && this.convo && this.convo.shown;
      if (this.choice || frozen) {
        const lay = this._choiceLayout(this.choice || frozen);
        for (const it of lay.items) {
          const hov = this.hover && this.hover.kind === 'choice' && this.hover.i === it.i;
          it.lines.forEach((ln, k) => this.txt(c, (k ? '  ' : '> ') + ln, 6, it.y + (k + 1) * lay.lh - 1, frozen ? (it.i === frozen.picked ? '#ffffff' : '#6a4a8a') : hov ? '#ffff55' : '#c060ff', { size: lay.size }));
        }
        if (frozen) return;
        const arrow = (up, on, hov) => {                       // little scroll triangles at the right edge
          if (!on) return; c.fillStyle = hov ? '#ffff55' : '#c060ff';
          for (let r = 0; r < 4; r++) { const w = up ? 1 + r * 2 : 7 - r * 2, y = (up ? 150 : 188) + r; c.fillRect((311 - (w >> 1)) * S, y * S, w * S, S); }
        };
        arrow(true, lay.start > 0, this.hover && this.hover.kind === 'scroll' && this.hover.dir < 0);
        arrow(false, lay.more, this.hover && this.hover.kind === 'scroll' && this.hover.dir > 0);
        return;
      }
      this.txt(c, this._sentence(), 160, 152, this.busy && this.phase === 'do' ? '#aaaaaa' : '#55ffff', { align: 'center' });
      if (this.inv.length > 12) {
        const arrow = (up, on) => { if (!on) return; c.fillStyle = '#c060ff'; for (let r = 0; r < 4; r++) { const w = up ? 1 + r * 2 : 7 - r * 2, y = (up ? 158 : 190) + r; c.fillRect((315 - (w >> 1)) * S, y * S, w * S, S); } };
        arrow(true, this.invScroll > 0); arrow(false, Math.ceil(this.inv.length / 6) - 2 > this.invScroll);
      }
      this.verbs.forEach((v, i) => {
        const [x, y] = this.verbRect(i);
        const hov = this.hover && this.hover.kind === 'verb' && this.hover.ref === v, sel = this.verb === v.id;
        this.txt(c, v.label, x + 1, y + 9, sel ? '#ffffff' : hov ? '#ffff55' : '#c060ff', { size: 5, outline: sel ? '#6a1fa0' : '#000' });
      });
      for (let i = 0; i < 12; i++) {
        const [x, y, w, h] = this.slotRect(i);
        c.fillStyle = '#160c26'; c.fillRect(x * S, y * S, w * S, h * S);
        const id = this.inv[this.invScroll * 6 + i]; if (!id) continue;
        const it = this.items[id];
        const hov = this.hover && this.hover.kind === 'item' && this.hover.ref === it, sel = this.first && this.first.ref === it;
        if (hov || sel) { c.strokeStyle = sel ? '#ffffff' : '#ffff55'; c.lineWidth = S; c.strokeRect(x * S + 1, y * S + 1, w * S - 2, h * S - 2); }
        c.drawImage(this.icon(it), (x + 5) * S, (y + 2) * S, 16 * S, 16 * S);
      }
    }
    _drawCursor(c) {
      if (!this.mouse.in) return;
      if (this.mode === 'play' && this.hero.hidden) return;     // no crosshair until the hero has appeared (e.g. during an intro)
      const x = Math.round(this.mouse.x * S), y = Math.round(this.mouse.y * S);
      const col = this.locked ? '#888888' : (this.hover && this.hover.kind !== 'choice' && this.hover.kind !== 'scroll' ? '#ffff55' : '#ffffff');
      const gap = 4, len = 11, th = 3, o = 2;
      const arms = (cl, p) => { c.fillStyle = cl;
        c.fillRect(x - gap - len - p, y - th / 2 - p, len + 2 * p, th + 2 * p); c.fillRect(x + gap - p, y - th / 2 - p, len + 2 * p, th + 2 * p);
        c.fillRect(x - th / 2 - p, y - gap - len - p, th + 2 * p, len + 2 * p); c.fillRect(x - th / 2 - p, y + gap - p, th + 2 * p, len + 2 * p); };
      arms('#000', o); arms(col, 0);
    }
    _drawTitle(c) {
      c.fillStyle = 'rgba(20,0,40,0.62)'; c.fillRect(0, 0, W * S, H * S);
      const t = this.adv.title || 'ADVENTURE', cols = ['#ff4f9a', '#ffd23f', '#55ffff', '#9bff6b', '#c27bff', '#ff9a1f'];
      const size = 16, total = t.length * size;
      for (let i = 0; i < t.length; i++) {
        const bob = Math.sin(this.t * 3 + i * 0.7) * 3;
        this.txt(c, t[i], 160 - total / 2 + i * size, 70 + bob, cols[i % cols.length], { size, lw: 4 });
      }
      this.txt(c, this.adv.subtitle || '', 160, 92, '#ffffff', { size: 6, align: 'center' });
      if (Math.floor(this.t * 2) % 2 === 0) this.txt(c, this._hasSave ? 'CLICK = NEW GAME' : 'CLICK TO START', 160, 136, '#ffff55', { size: 8, align: 'center' });
      if (this._hasSave) this.txt(c, 'PRESS C TO CONTINUE', 160, 150, '#8dffb0', { size: 6, align: 'center' });
      this.txt(c, 'Click a verb, then a thing.  Right-click = look.  Double-click = run.', 160, 184, '#aaaaaa', { size: 5, align: 'center' });
      this.txt(c, 'Hold Tab = highlight   H = hint   M = mute' + (this.variantNames.length > 1 ? '   V = art style' : ''), 160, 194, '#aaaaaa', { size: 5, align: 'center' });
    }
    _drawEnd(c) {
      const lines = this.endLines || [];
      lines.forEach((l, i) => {
        const big = i === 0, a = clamp(this.endT - i * 0.8, 0, 1);
        c.globalAlpha = a;
        this.txt(c, l, 160, big ? 56 : 84 + (i - 1) * 14, big ? ['#ff4f9a', '#ffd23f', '#55ffff'][Math.floor(this.t * 4) % 3] : '#ffffff', { size: big ? 14 : 6, align: 'center', lw: big ? 4 : 2 });
      });
      c.globalAlpha = 1;
      if (this.endT > 2 && Math.floor(this.t * 2) % 2 === 0) this.txt(c, 'Click to play again', 160, 185, '#ffff55', { size: 6, align: 'center' });
      this._drawCursor(c);
    }
  }

  global.PAC = { Game, Snd, W, H, SH, S };
})(window);
