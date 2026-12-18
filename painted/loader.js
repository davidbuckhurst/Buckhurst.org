/* ==========================================================================
   PACEngine loader: reads a game.yaml (+ PNG graphics) and builds the adventure
   object the engine runs.  Usage:  const adv = await PAC.load('games/pearly-gates/game.yaml');
   Requires js-yaml (global `jsyaml`).  See README.md for the YAML reference.
   ========================================================================== */
(function (global) {
  'use strict';
  const PAC = global.PAC;
  const SOUNDS = ['click', 'pickup', 'combine', 'error', 'plop', 'thud', 'creak', 'win'];
  const VERBS = ['look', 'pickup', 'open', 'close', 'push', 'talk', 'use'];
  const COLORS = { black: '#000000', white: '#ffffff' };
  const list = x => (x == null ? [] : Array.isArray(x) ? x : [x]);
  const rnd = a => a[Math.floor(Math.random() * a.length)];
  const dirOf = s => (/^l/i.test(String(s)) ? 'l' : 'r');


  PAC.load = async function load(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Cannot load ${url} (HTTP ${res.status})`);
    const baseDir = url.replace(/[^/]*$/, '');
    const parse = (text, file) => { try { return global.jsyaml.load(text) || {}; } catch (e) { throw new Error(`Problem reading ${file}:\n\n${e.message}`); } };
    const doc = parse(await res.text(), url);

    /* ---- folder layout: scenes/<id>/<id>.yaml + <id>.png, items/<id>/..., characters/<id>/... ----
       Expanded here into the same structure as an inline game, so everything below is unchanged. */
    const folderRooms = {};
    if (doc.scenes) {
      const get = async (p, what) => {
        const r = await fetch(baseDir + p);
        if (!r.ok) throw new Error(`Cannot load the ${what} file ${baseDir + p} (HTTP ${r.status}). Check the name listed in ${url}`);
        return parse(await r.text(), baseDir + p);
      };
      const pre = (v, dir) => (typeof v === 'string' ? dir + v : v && typeof v === 'object' && v.image ? Object.assign({}, v, { image: dir + v.image }) : v);
      const preMap = (m, dir) => m && Object.fromEntries(Object.entries(m).map(([k, v]) => [k, pre(v, dir)]));
      doc.graphics = '.'; doc.dialogues = doc.dialogues || {}; doc.scripts = doc.scripts || {};
      const chars = {};
      const loadChar = async (id, base = '') => (chars[base + id] = chars[base + id] || get(`${base}characters/${id}/${id}.yaml`, 'character'));
      const loadItems = async (ids, base, into) => { for (const id of list(ids)) {
        if (into[id]) throw new Error(`Item "${id}" is defined twice (second time under ${base || 'the game folder'})`);
        into[id] = Object.assign({}, await get(`${base}items/${id}/${id}.yaml`, 'item'), { icon: `${base}items/${id}/${id}.png` }); } };
      const allItems = {};
      if (Array.isArray(doc.items)) await loadItems(doc.items, '', allItems); else Object.assign(allItems, doc.items || {});
      if (typeof doc.hero === 'string') {
        const hid = doc.hero, d = Object.assign({}, await loadChar(hid));
        doc.heroId = hid; doc.hero = Object.assign(d, { sprite: `characters/${hid}/${hid}.png` });
      }
      if (doc.start && doc.start.scene && !doc.start.room) doc.start = Object.assign({}, doc.start, { room: doc.start.scene });
      const rooms = {};
      for (const sid of list(doc.scenes)) {
        const path = `scenes/${sid}/${sid}.yaml`, dir = `scenes/${sid}/`, d = await get(path, 'scene');
        const room = Object.assign({}, d);
        room.layers = [...list(d.behind).map(l => pre(l, dir)), dir + sid + '.png', ...list(d.layers).map(l => pre(l, dir))];   // behind: sky/clouds; layers: extras in front
        room.mainLayer = list(d.behind).length;                      // which of those is the scene picture itself
        if (d.variants) room.variants = preMap(d.variants, dir);     // alternative pictures for it: { name: path }, switched with the V key
        room.objects = {};
        for (const [oid, od] of Object.entries(d.objects || {})) room.objects[oid] = Object.assign({}, od, od.image ? { image: pre(od.image, dir) } : {}, od.sprites ? { sprites: preMap(od.sprites, dir) } : {});
        for (const [cid, place] of Object.entries(d.characters || {})) {
          const c = Object.assign({}, await loadChar(cid, dir)), cdir = `${dir}characters/${cid}/`, png = cdir + cid + '.png';
          const def = Object.assign({}, c, place || {});
          def.image = c.frames ? { image: png, frames: c.frames, fps: c.fps } : png;
          if (c.sprites) { def.sprites = preMap(c.sprites, cdir); delete def.image; }
          delete def.frames; delete def.fps;
          room.objects[cid] = def;
        }
        delete room.characters; delete room.behind;
        await loadItems(d.items, dir, allItems); delete room.items;
        for (const [what, into] of [['dialogues', doc.dialogues], ['scripts', doc.scripts]])
          for (const [k, val] of Object.entries(d[what] || {})) { if (into[k]) throw new Error(`${what} "${k}" is defined twice (second time in ${path})`); into[k] = val; }
        delete room.dialogues; delete room.scripts;
        rooms[sid] = room; folderRooms[sid] = path;
      }
      doc.rooms = rooms; doc.items = allItems; delete doc.scenes; delete doc.characters;
    }

    /* `rooms:` may list files (one YAML file per screen) as well as, or instead of, inline screens */
    const roomFiles = Object.assign({}, folderRooms);
    if (doc.rooms) {
      const entries = Array.isArray(doc.rooms) ? doc.rooms.map(p => [null, p]) : Object.entries(doc.rooms), rooms = {};
      doc.dialogues = doc.dialogues || {}; doc.scripts = doc.scripts || {};
      for (const [key, v] of entries) {
        if (typeof v !== 'string') { rooms[key] = v; continue; }
        const rr = await fetch(baseDir + v);
        if (!rr.ok) throw new Error(`Cannot load the screen file ${baseDir + v} (HTTP ${rr.status}). Check the path in rooms: of ${url}`);
        const rd = parse(await rr.text(), baseDir + v), rid = key || rd.id || v.replace(/^.*\//, '').replace(/\.ya?ml$/i, '');
        if (rooms[rid]) throw new Error(`Two screens are called "${rid}" (${v}). Screen ids must be unique.`);
        for (const [what, into] of [['dialogues', doc.dialogues], ['scripts', doc.scripts]])      // a screen's own dialogues/scripts are shared by the whole game
          for (const [k, val] of Object.entries(rd[what] || {})) { if (into[k]) throw new Error(`${what} "${k}" is defined twice (second time in ${v})`); into[k] = val; }
        delete rd.dialogues; delete rd.scripts; delete rd.id;
        rooms[rid] = rd; roomFiles[rid] = v;
      }
      doc.rooms = rooms;
    }
    const gdir = url.replace(/[^/]*$/, '') + (doc.graphics || 'graphics') + '/';
    const RES = doc.resolution || 1;                   // hi-res art: pictures are `resolution` times bigger than the 320-wide screen
    const errors = [], checks = [];
    const err = m => errors.push(m);

    /* ---------------------------- images ---------------------------- */
    const paths = new Set();
    (function scan(n) {
      if (typeof n === 'string') { if (/\.(png|gif|jpe?g)$/i.test(n)) paths.add(n); }
      else if (n && typeof n === 'object') Object.values(n).forEach(scan);
    })(doc);
    const imgs = {};
    await Promise.all([...paths].map(p => new Promise(resolve => {
      const im = new Image();
      im.onload = () => { imgs[p] = im; resolve(); };
      im.onerror = () => { err(`Missing image: ${gdir}${p}`); resolve(); };
      im.src = gdir + p;
    })));
    const img = (p, where) => { if (!imgs[p]) { if (!paths.has(p)) err(`${where}: image "${p}" not found`); return new Image(); } return imgs[p]; };

    /* --------------------------- sprites ---------------------------- */
    function spriteDef(v, where) {
      const d = typeof v === 'string' ? { image: v } : v || {};
      const im = img(d.image, where), frames = d.frames || 1;
      const sw = Math.floor((im.width || frames) / frames), sh = im.height || 1;
      return { img: im, frames, sw, sh, fw: sw / RES, fh: sh / RES, fps: d.fps || 6, loop: d.loop !== false };
    }

    /* ----------------------- conditions & actions ------------------------ */
    const items = {}, objs = {}, scripts = {}, dialogues = {}, rooms = {};
    const itemExists = (id, where) => checks.push(() => { if (!items[id]) err(`${where}: unknown item "${id}"`); });
    const objExists = (id, where) => checks.push(() => { if (!objs[id]) err(`${where}: unknown object "${id}"`); });

    function cond(expr, where) {
      if (Array.isArray(expr)) { const fs = expr.map(e => cond(e, where)); return g => fs.every(f => f(g)); }
      let s = String(expr).trim(), neg = false;
      if (/^(not\s+|!)/.test(s)) { neg = true; s = s.replace(/^(not\s+|!)/, '').trim(); }
      let f;
      if (/^has\s+/.test(s)) { const id = s.replace(/^has\s+/, ''); itemExists(id, where); f = g => g.has(id); }
      else f = g => !!g.flags[s];
      return neg ? g => !f(g) : f;
    }

    function compile(actions, where) {
      const fns = list(actions).map((a, i) => act(a, `${where}[${i}]`));
      return async g => { for (const f of fns) await f(g); };
    }

    function xy(v, where) {
      const p = Array.isArray(v) ? v : v && v.to;
      if (!Array.isArray(p) || p.length !== 2) { err(`${where}: expected [x, y]`); return [0, 0]; }
      return p;
    }

    function act(a, where) {
      if (typeof a === 'string') return g => g.say(a);
      if (!a || typeof a !== 'object' || Array.isArray(a)) { err(`${where}: not a valid action`); return () => {}; }
      if ('if' in a) {
        const c = cond(a.if, where), t = compile(a.then, where + '.then'), e = compile(a.else, where + '.else');
        return g => (c(g) ? t(g) : e(g));
      }
      const key = Object.keys(a)[0], v = a[key], at = `${where} (${key})`;
      const dot = key.indexOf('.'), target = dot > 0 ? key.slice(0, dot) : null, verb = dot > 0 ? key.slice(dot + 1) : key;

      /* ---- actions on a character/object:  gummo.say, hero.walk_to, door.play ... ---- */
      if (target) {
        if (target !== 'hero') objExists(target, at);
        const actor = g => (target === 'hero' ? g.hero : objs[target]);
        const needObj = () => { if (target === 'hero') err(`${at}: only objects can do this`); };
        switch (verb) {
          case 'say': return g => g.say(String(v), actor(g));
          case 'walk_to': {
            const [x, y] = xy(v, at), speed = (v && v.speed) || 40;
            return target === 'hero' ? g => g.walkTo(x, y) : g => g.moveObj(objs[target], x, y, speed);
          }
          case 'move_to': {
            needObj(); const [x, y] = xy(v, at), ms = (v && v.ms) || 500, easeIn = v && v.ease === 'in';
            return g => { const o = objs[target], x0 = o.x, y0 = o.y;
              return g.tween(ms, k => { const e = easeIn ? k * k : k; o.x = x0 + (x - x0) * e; o.y = y0 + (y - y0) * e; }); };
          }
          case 'face': return g => { const d = dirOf(v) === 'l' ? -1 : 1; if (target === 'hero') g.face(d); else objs[target].dir = d; };
          case 'sprite': case 'play': {
            needObj();
            checks.push(() => { const o = objs[target]; if (o && !o._sprites[v]) err(`${at}: "${target}" has no sprite named "${v}"`); });
            return async g => { const o = objs[target]; setSprite(g, o, v); if (verb === 'play') await g.wait(o._sp.frames / o._sp.fps * 1000); };
          }
          case 'jump_to': { if (target !== 'hero') err(`${at}: only the hero can jump`); const [x, y] = xy(v, at), ms = (v && v.ms) || 650, ht = (v && v.height) || 16;
            return g => { const h = g.hero, x0 = h.x, y0 = h.y; return g.tween(ms, k => { h.x = x0 + (x - x0) * k; h.y = y0 + (y - y0) * k; h.lift = Math.sin(Math.PI * k) * ht; if (k >= 1) h.lift = 0; }); }; }
          case 'rise': if (target !== 'hero') err(`${at}: only the hero can rise`); return g => { const h = g.hero; h.hidden = false; h.rise = 1; return g.tween(Number(v) || 1500, k => { h.rise = 1 - k; }); };
          case 'fade_out': return g => { const a2 = actor(g); return g.tween(Number(v) || 1000, k => { a2.alpha = 1 - k; }); };
          case 'hide': return g => { actor(g)[target === 'hero' ? 'hidden' : 'hidden'] = true; };
          case 'show': return g => { actor(g).hidden = false; };
        }
        err(`${at}: unknown action "${verb}"`); return () => {};
      }

      /* ---- global actions ---- */
      switch (verb) {
        case 'say': return g => g.say(String(v));
        case 'focus': return g => { if (g.convo) g.convo.focus = v; };
        case 'offer': { const ids = list(v).map(String); return g => ids.forEach(k => { g.flags['_on_' + k] = true; delete g.flags['_off_' + k]; }); }     // add a dialogue option
        case 'withdraw': { const ids = list(v).map(String); return g => ids.forEach(k => { g.flags['_off_' + k] = true; delete g.flags['_on_' + k]; }); }
        case 'set': { const ids = list(v).map(String); return g => ids.forEach(k => { g.flags[k] = true; }); }
        case 'clear': { const ids = list(v).map(String); return g => ids.forEach(k => { g.flags[k] = false; }); }
        case 'take': { const ids = list(v); ids.forEach(id => itemExists(id, at)); return g => ids.forEach(id => g.give(id)); }
        case 'remove': { const ids = list(v); ids.forEach(id => itemExists(id, at)); return g => ids.forEach(id => g.remove(id)); }
        case 'hide': { const ids = list(v); ids.forEach(id => objExists(id, at)); return g => ids.forEach(id => { objs[id].hidden = true; }); }
        case 'show': { const ids = list(v); ids.forEach(id => objExists(id, at)); return g => ids.forEach(id => { objs[id].hidden = false; }); }
        case 'wait': return g => g.wait(Number(v) || 0);
        case 'particles': { const at2 = xy(v && v.at, at + '.at'); return g => g.emit({ x: at2[0], y: at2[1], rx: v.spread, ms: v.ms, rate: v.rate, rise: v.rise, colors: v.colors }); }       // salt, dust... rising from a point (doesn't wait)
        case 'sound': if (!SOUNDS.includes(v)) err(`${at}: unknown sound "${v}" (try: ${SOUNDS.join(', ')})`); return g => g.sfx(v);
        case 'fade': {
          const color = typeof v === 'object' ? v.color : v, ms = (typeof v === 'object' && v.ms !== undefined) ? v.ms : 1200;
          return color === 'clear' ? g => g.fadeTo(0, ms) : g => g.fadeTo(1, ms, COLORS[color] || color);
        }
        case 'walk_to': { const [x, y] = xy(v, at); return g => g.walkTo(x, y); }
        case 'face': return g => g.face(dirOf(v) === 'l' ? -1 : 1);
        case 'lock': return g => g.lock();
        case 'unlock': return g => g.unlock();
        case 'run': checks.push(() => { if (!scripts[v]) err(`${at}: unknown script "${v}"`); }); return g => scripts[v](g);
        case 'dialogue': checks.push(() => { if (!dialogues[v]) err(`${at}: unknown dialogue "${v}"`); }); return g => dialogues[v](g);
        case 'end': return g => g.end(list(v).map(String));
        case 'one_of': { const fns = list(v).map((x, i) => compile(x, `${at}[${i}]`)); return g => rnd(fns)(g); }
        case 'go': {
          const to = v && v.room, [x, y] = xy(v && v.at, at);
          checks.push(() => { if (!rooms[to]) err(`${at}: unknown room "${to}"`); });
          return g => g.setRoom(to, x, y, dirOf(v.facing || 'right') === 'l' ? -1 : 1);
        }
      }
      /* script style:  - jo: Says stuff   /   - maureen: Replies   (a speaker's name followed by their line) */
      if (!target && typeof v === 'string') {
        const hn = String((doc.hero && doc.hero.name) || '').toLowerCase();
        const speaker = key === 'hero' || key === doc.heroId || key.toLowerCase() === hn ? 'hero' : key;
        return act({ [speaker + '.say']: v }, where);
      }
      err(`${at}: unknown action "${verb}"`); return () => {};
    }

    function setSprite(g, o, name) { o._sp = o._sprites[name]; o._t0 = g.t; fitHit(o); }
    function fitHit(o) { if (!o._area && o._sp) o.hit = [-o._sp.fw / 2, -o._sp.fh, o._sp.fw, o._sp.fh]; }

    /* ---------------------------- walkable ---------------------------- */
    function parseShape(s, where) {
      const t = String(s).trim().split(/\s+/); let block = false;
      if (t[0] === 'block') { block = true; t.shift(); }
      const kind = t.shift(), n = t.join(' ').split(/[\s,]+/).filter(Boolean).map(Number);
      if (n.some(isNaN)) { err(`${where}: bad numbers in "${s}"`); return { inside: () => false }; }
      let inside;
      if (kind === 'rect' && n.length === 4) inside = (x, y) => x >= n[0] && x < n[0] + n[2] && y >= n[1] && y < n[1] + n[3];
      else if (kind === 'ellipse' && n.length === 4) inside = (x, y) => ((x - n[0]) / n[2]) ** 2 + ((y - n[1]) / n[3]) ** 2 < 1;
      else if (kind === 'polygon' && n.length >= 6 && n.length % 2 === 0) {
        inside = (x, y) => { let c = false; for (let i = 0, j = n.length - 2; i < n.length; j = i, i += 2) {
          if ((n[i + 1] > y) !== (n[j + 1] > y) && x < (n[j] - n[i]) * (y - n[i + 1]) / (n[j + 1] - n[i + 1]) + n[i]) c = !c; } return c; };
      } else { err(`${where}: expected "rect x y w h", "ellipse cx cy rx ry" or "polygon x y x y x y ..." but got "${s}"`); inside = () => false; }
      return { block, inside };
    }

    /* ------------------- pass 1: items, rooms, objects ------------------- */
    for (const [id, d] of Object.entries(doc.items || {})) {
      const icon = img(d.icon, `items.${id}.icon`);
      items[id] = { name: d.name || id, draw(c) { c.drawImage(icon, 0, 0, c.canvas.width, c.canvas.height); } };
    }
    for (const [rid, rd] of Object.entries(doc.rooms || {})) {
      const room = rooms[rid] = { name: rd.name || rid, scale: rd.scale || [100, 0.7, 140, 1], objects: [] };
      const layers = list(rd.layers).map((l, i) => { const d = typeof l === 'string' ? { image: l } : l; return { img: img(d.image, `rooms.${rid}.layers[${i}]`), drift: d.drift || 0 }; });
      const variants = {};
      for (const [vn, vp] of Object.entries(rd.variants || {})) variants[vn] = img(vp, `rooms.${rid}.variants.${vn}`);
      room.variantNames = Object.keys(variants);
      // a variant bigger than the screen in a normal-resolution game is drawn by the engine at full size, behind the pixel-art characters
      room.hiresVariant = g => { const v = RES === 1 && g.variant && variants[g.variant]; return v && v.width > 320 ? v : null; };
      room.fx = (c, g, t) => room.hiresVariant(g) ? null : layers.forEach((L, li) => {
        if (li === rd.mainLayer && g.variant && variants[g.variant]) L = { img: variants[g.variant], drift: 0 };          // an art variant replaces the scene picture
        const w = L.img.width / RES, h = L.img.height / RES;
        if (!L.drift) return c.drawImage(L.img, 0, 0, w, h);
        const x = ((t * L.drift) % w + w) % w, xx = RES > 1 ? x : Math.round(x);
        c.drawImage(L.img, xx, 0, w, h); c.drawImage(L.img, xx - w, 0, w, h);
      });
      // ambient particles: every now and then (e.g. salt drifting up from a hole) while the hero is in this scene
      room.ambient = list(rd.ambient).map((a2, i) => { const w2 = `rooms.${rid}.ambient[${i}]`; return { at: xy(a2.at, w2 + '.at'), spread: a2.spread, rise: a2.rise, rate: a2.rate ?? 14, ms: a2.ms ?? 1500, every: Array.isArray(a2.every) ? a2.every : [a2.every || 6, a2.every || 6], colors: a2.colors, when: a2.if !== undefined ? cond(a2.if, w2 + '.if') : null }; });
      if (rd.on_enter) room.onEnter = compile(rd.on_enter, `rooms.${rid}.on_enter`);       // runs each time the hero walks in
      const shapes = list(rd.walkable).map((s, i) => parseShape(s, `rooms.${rid}.walkable[${i}]`));
      room.walkable = (x, y) => {
        let ok = false;
        for (const s of shapes) if (s.inside(x, y)) ok = !s.block;
        if (!ok) return false;
        for (const o of room.objects) if (o.blocks && !o.hidden) {
          const [dx, dy, w, h] = o.blocks;
          if (x >= o.x + dx && x < o.x + dx + w && y >= o.y + dy && y < o.y + dy + h) return false;
        }
        return true;
      };
      // screen exits: clickable zones that walk Jo off to another room
      list(rd.exits).forEach((e, i) => {
        const where = `rooms.${rid}.exits[${i}]`, id = `exit_${rid}_${i}`;
        if (!e || !e.name || !Array.isArray(e.area) || !e.to || !e.at) { err(`${where}: needs name, area [x,y,w,h], to (room) and at [x,y]`); return; }
        const o = objs[id] = { id, name: e.name, x: 0, y: 0, hidden: false, _sprites: {}, _sp: null, _t0: 0, on: {}, useWith: {}, give: {}, _def: {}, _where: where,
                               hit: e.area.slice(), _area: true, sortY: e.z !== undefined ? e.z : 60 };
        o.walk = e.walk ? xy(e.walk, where + '.walk') : [Math.max(10, Math.min(310, e.area[0] + e.area[2] / 2)), Math.max(104, Math.min(138, e.area[1] + e.area[3] / 2))];
        o.near = true;
        o._exit = e;
        room.objects.push(o);
      });
      for (const [oid, d] of Object.entries(rd.objects || {})) {
        if (objs[oid] || oid === 'hero') err(`rooms.${rid}.objects.${oid}: duplicate or reserved object id`);
        const where = `rooms.${rid}.objects.${oid}`;
        const o = objs[oid] = { id: oid, name: d.name || oid, x: 0, y: 0, hidden: !!d.hidden, color: d.color, blocks: d.blocks,
                                _sprites: {}, _sp: null, _t0: 0, on: {}, useWith: {}, give: {}, giveDefault: d.give_default, _def: d, _where: where };
        if (d.at) [o.x, o.y] = xy(d.at, where + '.at');
        if (d.face) o.face = dirOf(d.face);
        if (d.z !== undefined) o.sortY = d.z;
        if (d.walk) o.walk = xy(d.walk, where + '.walk');
        if (d.image) o._sprites.default = spriteDef(d.image, where + '.image');
        for (const [n, s] of Object.entries(d.sprites || {})) o._sprites[n] = spriteDef(s, `${where}.sprites.${n}`);
        const first = d.sprite || Object.keys(o._sprites)[0];
        if (first) {
          if (!o._sprites[first]) err(`${where}: sprite "${first}" not defined`);
          o._sp = o._sprites[first];
          o.head = [0, -o._sp.fh + 2];
          o.draw = (c, g, ob, t) => {
            const s = ob._sp; if (!s || !s.img.width) return;
            const el = t - ob._t0; let f = 0;
            if (s.frames > 1) { f = Math.floor(el * s.fps); f = s.loop ? f % s.frames : Math.min(f, s.frames - 1); }
            if (ob.alpha !== undefined) { c.save(); c.globalAlpha = ob.alpha; }
            const R = RES > 1 ? (v => v) : Math.round;
            c.drawImage(s.img, f * s.sw, 0, s.sw, s.sh, R(ob.x - s.fw / 2), R(ob.y - s.fh), s.fw, s.fh);
            if (ob.alpha !== undefined) c.restore();
          };
        }
        if (d.area) {
          o._area = true; o.hit = [d.area[0] - o.x, d.area[1] - o.y, d.area[2], d.area[3]];
          if (!d.at && !d.walk) o.walk = [Math.max(12, Math.min(308, d.area[0] + d.area[2] / 2)), 112];   // floor below the area
        } else fitHit(o);
        if (d.look_from_afar === true || (d.look_from_afar === undefined && !d.at && !d.walk)) o.near = false;
        if (!o.hit) err(`${where}: needs an "image" or an "area: [x, y, w, h]" so it can be clicked`);
        room.objects.push(o);
      }
    }

    /* -------------- pass 2: scripts, handlers, dialogue, combos -------------- */
    const scriptFns = {};
    for (const [id, a] of Object.entries(doc.scripts || {})) scripts[id] = async g => { await scriptFns[id](g); };
    for (const [id, a] of Object.entries(doc.scripts || {})) scriptFns[id] = compile(a, `scripts.${id}`);

    for (const [id, opts] of Object.entries(doc.dialogues || {})) {
      let auto = 0;
      const flat = [];                                   // `next:` chains become hidden options revealed by their parent
      const flatten = (arr, group) => list(arr).forEach(o => {
        if (!o || o.next === undefined) { flat.push(group && o && typeof o === 'object' ? Object.assign({}, o, { group }) : o); return; }
        const nk = list(o.next), multi = nk.length > 1, kg = multi ? `_g${auto++}` : group;   // several follow-ups = their own sub-menu
        const kids = nk.map(k => (k && typeof k === 'object' ? Object.assign({}, k, { id: k.id !== undefined ? k.id : `_n${auto++}`, hidden: true, _kid: true }) : k));
        flat.push(Object.assign({}, o, { next: undefined, group, then: [...list(o.then), ...kids.filter(k => k && k.id !== undefined).map(k => ({ offer: k.id })), ...(multi ? [{ focus: kg }] : [])] }));
        flatten(kids, kg);
      });
      flatten(opts);
      const defs = flat.map((o, i) => {
        const w = `dialogues.${id}[${i}]`;
        if (!o || o.ask === undefined) err(`${w}: each dialogue option needs an "ask:" line`);
        const oid = o && o.id !== undefined ? String(o.id) : null;
        return { key: `_dlg_${id}_${i}`, oid, group: o && o.group, hidden: !!(o && o.hidden), ask: String((o || {}).ask), once: !(o && (o.persistent || (o.exit && !o._kid))), exit: !!(o && o.exit), kid: !!(o && o._kid), silent: !!(o && o.silent),
                 when: o && o.if !== undefined ? cond(o.if, w) : null, then: compile(o && o.gives !== undefined ? [...list(o.then), { take: o.gives }] : o && o.then, w + '.then') };
      });
      if (!defs.some(o => o.exit)) defs.push({ key: `_dlg_${id}_exit`, oid: null, group: undefined, hidden: false, ask: 'Goodbye.', exit: true, once: false, silent: false, when: null, then: async () => {} });   // always a way out
      dialogues[id] = async g => { const outer = g.convo; g.convo = {}; try {
        for (;;) {
          let vis = defs.filter(o => (!o.when || o.when(g)) && !(o.once && g.flags[o.key]) && (o.hidden ? g.flags['_on_' + o.oid] : !(o.oid && g.flags['_off_' + o.oid])));
          if (g.convo.focus) { const sub = vis.filter(x => x.group === g.convo.focus); if (sub.length) vis = sub; else g.convo.focus = null; }   // inside a follow-up sub-menu: only its options
          if (!vis.length) return;
          const o = vis[await g.choose(vis.map(x => x.ask))];
          if (o.once) g.flags[o.key] = true;
          if (!o.silent) await g.say(o.ask);
          await o.then(g);
          if (o.exit && o.kid) {                    // `exit: true` on a follow-up: leave its sub-menu for the top-level menu
            if (o.group) { g.convo.focus = null; for (const x of defs) if (x.group === o.group && x.oid) { g.flags['_off_' + x.oid] = true; delete g.flags['_on_' + x.oid]; } }      // ...and close the rest of that sub-menu
            continue;
          }
          if (o.exit) return;                     // `exit: true` on a top-level option ends the conversation
        }
      } finally { g.convo = outer || null; } };       // a dialogue started from inside another hands the conversation back
    }

    for (const [id, d] of Object.entries(doc.items || {})) if (d.look !== undefined) items[id].look = compile(d.look, `items.${id}.look`);

    for (const o of Object.values(objs)) if (o._exit) {          // screen exits: fade out, change room, fade in
      const e = o._exit;
      o.on.walk = compile([{ lock: true }, { fade: { color: 'black', ms: 300 } }, { go: { room: e.to, at: e.at, facing: e.facing || 'right' } }, { fade: { color: 'clear', ms: 300 } }, { unlock: true }], o._where);
      o.on.look = async g => g.say(e.look || `That way leads to ${e.name}.`);
    }
    for (const o of Object.values(objs)) {
      const d = o._def, w = o._where;
      for (const v of VERBS) if (d[v] !== undefined) o.on[v] = compile(d[v], `${w}.${v}`);
      if (d.takeable) {
        itemExists(d.takeable, `${w}.takeable`);
        if (!o.on.pickup) o.on.pickup = async g => { o.hidden = true; g.give(d.takeable); if (d.pickup_msg) await g.say(d.pickup_msg); };
      }
      for (const [item, a] of Object.entries(d.use_with || {})) { itemExists(item, `${w}.use_with`); o.useWith[item] = compile(a, `${w}.use_with.${item}`); }
      for (const [item, a] of Object.entries(d.give || {})) { itemExists(item, `${w}.give`); o.give[item] = compile(a, `${w}.give.${item}`); }
      for (const k of Object.keys(d)) if (!KNOWN.includes(k)) err(`${w}: unknown property "${k}"`);
    }

    const combos = list(doc.combine).map((c, i) => {
      const w = `combine[${i}]`;
      if (!Array.isArray(c.items) || c.items.length !== 2) { err(`${w}: "items" must list exactly two item ids`); return null; }
      c.items.forEach(id => itemExists(id, w));
      return { a: c.items[0], b: c.items[1], run: compile(c.do, w + '.do') };
    }).filter(Boolean);

    /* ----------------------------- hints (H key) ----------------------------- */
    const hints = list(doc.hints).map((h, i) => {
      const w = `hints[${i}]`;
      if (!h || (h.say === undefined && h.do === undefined)) { err(`${w}: each hint needs a "say:" (a sentence or a list of actions)`); return { when: () => false, run: async () => {} }; }
      return { when: h.if !== undefined ? cond(h.if, w) : () => true, run: compile(h.say !== undefined ? h.say : h.do, w + '.say') };
    });

    /* ---------------------------- hero + start ---------------------------- */
    const h = doc.hero || {};
    const hsheet = img(h.sprite, 'hero.sprite'), fs = h.frame_size || [16, 30];
    const hero = { name: h.name || 'Hero', color: h.color, img: hsheet, sw: fs[0], sh: fs[1], fw: fs[0] / RES, fh: fs[1] / RES,
                   idle: h.idle || 0, walk: h.walk || [0], talk: h.talk !== undefined ? h.talk : 0, fps: h.walk_fps || 7 };
    const st = doc.start || {};
    if (!rooms[st.room]) err(`start.room: unknown room "${st.room}"`);
    const [sx, sy] = xy(st.at || [160, 120], 'start.at');

    checks.forEach(f => f());
    if (errors.length) throw new Error(`Problems in ${url}:\n\n` + errors.map(e => '  - ' + e.replace(/^rooms\.([\w-]+)\./, (m, id) => (roomFiles[id] ? `${roomFiles[id]} > ` : m))).join('\n'));

    return {
      resolution: RES, title: doc.title || 'ADVENTURE', subtitle: doc.subtitle || '', hero, speed: h.speed, verbs: doc.verbs,
      start: { room: st.room, x: sx, y: sy, dir: dirOf(st.facing || 'right') === 'l' ? -1 : 1 },
      items, combos, rooms, hints, dialogues,
      variants: [...new Set(Object.values(rooms).flatMap(r => r.variantNames || []))],       // art variants offered by the V key         // (dialogues is exposed for the test harness)
      intro: doc.intro ? compile(doc.intro, 'intro') : null,
    };
  };

  const KNOWN = ['name', 'at', 'image', 'sprites', 'sprite', 'area', 'walk', 'face', 'z', 'color', 'blocks', 'hidden', 'look_from_afar',
                 'takeable', 'pickup_msg', 'use_with', 'give', 'give_default', ...VERBS];
})(window);
