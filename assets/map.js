// The front-page circles. The nested list in index.html is a tree; whichever
// circle is open sits in the middle, its neighbours are linked around it, and
// their neighbours show as small dots.
{
  const nav = document.getElementById('map');
  const nodes = [...nav.querySelectorAll('a')].map(el => ({ el, near: [], label: el.textContent, off: [0, 0], speed: [0, 0], swell: 0 }));
  const byEl = new Map(nodes.map(n => [n.el, n]));
  for (const n of nodes) {
    const up = n.el.parentElement.parentElement.closest('li');
    n.parent = up ? byEl.get(up.querySelector('a')) : null;
    if (n.parent) { n.near.push(n.parent); n.parent.near.push(n); }
  }
  const root = nodes[0];
  let open = root, orbit, leaving = false, held = null;
  // With a mouse, circles start small and grow when pointed at. A touch screen
  // has nothing to point with, so there they are always full size.
  const points = matchMedia('(hover: hover)');

  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('aria-hidden', 'true');
  nav.prepend(svg);
  for (const n of nodes) if (n.parent) {
    n.line = document.createElementNS(svg.namespaceURI, 'polyline');
    svg.append(n.line);
  }

  // Decide where a circle should end up and what it shows there.
  const put = (n, x, y, r, kind, host = null, extra = 0) => {
    const { el } = n;
    n.extra = extra;   // how much bigger it gets when pointed at
    n.host = host;   // the circle it floats along with
    n.kind = kind;
    n.to = [x, y, r];
    n.seen = true;
    // Once a section is open, the home circle shrinks to a small labelled node.
    const back = n === root && kind === 'bud';
    el.className = (n === root ? 'home ' : '') + kind + (back ? ' back' : '');
    if (back) el.setAttribute('aria-label', 'Back to ' + n.label);
    else el.removeAttribute('aria-label');
    const reachable = kind === 'centre' || kind === 'bud';
    el.tabIndex = kind === 'bud' ? 0 : -1;   // the middle circle is only a label
    if (reachable) el.removeAttribute('aria-hidden');
    else el.setAttribute('aria-hidden', 'true');
  };

  const layout = () => {
    const w = nav.clientWidth, h = nav.clientHeight, count = open.near.length;
    const R = Math.min(w, h) * 0.155, r = R * 0.69;   // middle circle, buds
    const rest = points.matches ? Math.min(r, Math.max(r * 0.62, 48)) : r, trim = points.matches ? 0.78 : 1;
    const dr = r * 0.14, reach = r * 1.35 + dr;       // dots, and how far out they sit
    const small = r * 0.32;                           // the home circle when a section is open
    const cx = w / 2, cy = h / 2, edge = reach + dr + 8;
    let rx = cx - edge, ry = cy - edge;
    rx = Math.min(rx, ry * 1.5);
    ry = Math.min(ry, rx * 1.5);
    orbit = { cx, cy, rx, ry };
    for (const n of nodes) n.seen = false;
    put(open, cx, cy, open === root ? Math.max(R * 0.8 * trim, 47) : R * trim, 'centre');
    open.near.forEach((n, i) => {
      let turn = i * 2 * Math.PI / count;
      // In a busy section, leave room beside the home circle for its label.
      if (open !== root && count > 4 && i) turn = 1.5 + (i - 1) * (2 * Math.PI - 2.25) / (count - 2);
      const t = -Math.PI * 0.72 + turn;
      const dx = Math.cos(t) * rx, dy = Math.sin(t) * ry, a = Math.atan2(dy, dx);
      const size = n === root ? small : rest, out = reach - r + size;
      put(n, cx + dx, cy + dy, size, 'bud', null, n === root ? 0 : r - rest);
      const dots = n.near.filter(m => m !== open);
      dots.forEach((m, j) => {
        const b = a + (j - (dots.length - 1) / 2) * (n === root ? 0.6 : 0.34);
        put(m, cx + dx + Math.cos(b) * out, cy + dy + Math.sin(b) * out, n === root ? dr * 0.75 : dr, 'dot', n);
      });
    });
    // Anything further away waits, hidden, inside the circle it buds from.
    for (const n of nodes) if (!n.seen) {
      const at = n.parent && n.parent.seen ? n.parent : open;
      put(n, at.to[0], at.to[1], 0, 'off', at);
    }
  };

  // How far the lines are bent into the menu's shape, down and then across, and
  // how freely the circles float. Both change as the menu forms.
  let bend = 0, loose = 1;

  // Put every circle and line on the screen where `at` says, plus however far
  // it has floated or been pulled from there.
  const show = () => {
    for (const n of nodes) {
      const s = n.el.style, host = n.host, r = n.at[2] + n.swell * n.extra;
      let [x, y] = n.at;
      // A circle that grows pushes its dots outwards.
      if (n.kind === 'dot' && host.swell) {
        const dx = x - host.at[0], dy = y - host.at[1], d = Math.hypot(dx, dy) || 1;
        x += dx / d * host.swell * host.extra;
        y += dy / d * host.swell * host.extra;
      }
      n.now = [x, y, r];
      x += n.off[0] * loose;
      y += n.off[1] * loose;
      n.on = [x, y];
      s.setProperty('--d', 2 * r + 'px');
      s.setProperty('--x', x - r + 'px');
      s.setProperty('--y', y - r + 'px');
    }
    for (const n of nodes) if (n.line) {
      const [x1, y1] = n.parent.on, [x2, y2] = n.on;
      const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
      n.line.setAttribute('points', `${x1},${y1} ${mx + (x1 - mx) * bend},${my + (y2 - my) * bend} ${x2},${y2}`);
    }
  };

  // Take the circles as they look now, grown or not, as the place to move on from.
  const settle = () => {
    for (const n of nodes) {
      if (n.now) n.at = n.now;
      n.swell = 0;
    }
  };
  const pointedAt = n => n.extra > 0 && !leaving && !nav.classList.contains('moving')
    && (n.el.matches(':hover,:focus-visible') || !!held && held.n === n);

  // Draw the circles and lines part of the way (0 to 1) to where they are going.
  // The old layout turns gently as it leaves and the new one turns the same way
  // as it arrives. `way` is 1 for clockwise, -1 for anticlockwise.
  const TURN = 0.6;   // how far, in radians: about 35 degrees
  const shift = (p, turn) => {
    const { cx, cy, rx, ry } = orbit;
    // Turn a point about the middle, along the ellipse the buds sit on.
    const turned = ([x, y], a) => {
      const u = (x - cx) / rx, v = (y - cy) / ry, cos = Math.cos(a), sin = Math.sin(a);
      return [cx + rx * (u * cos - v * sin), cy + ry * (u * sin + v * cos)];
    };
    for (const n of nodes) {
      let [x, y, r] = n.to;
      if (p < 1) {
        const a = turned(n.from, turn * p), b = turned(n.to, turn * (p - 1));
        x = a[0] + (b[0] - a[0]) * p;
        y = a[1] + (b[1] - a[1]) * p;
        r = n.from[2] + (r - n.from[2]) * p;
      }
      n.at = [x, y, r];
    }
    show();
  };
  const paint = (p, way = 1) => {
    nav.classList.toggle('moving', p < 1);
    nav.style.setProperty('--label', Math.max(0, (p - 0.65) / 0.35));
    shift(p, way * TURN);
  };

  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const smooth = p => p * p * (3 - 2 * p);
  let run = 0;
  // Call `step` with 0 to 1 over `time` ms, then `done`. A newer run cancels it.
  const animate = (time, step, done) => {
    const id = ++run;
    const finish = () => {
      if (id !== run) return;
      run++;
      step(1);
      if (done) done();
    };
    let start;
    const tick = now => {
      if (id !== run) return;
      start ??= now;
      const p = (now - start) / time;
      if (p >= 1) return finish();
      step(p);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    // Browsers pause animation frames in hidden tabs, so make sure it finishes.
    setTimeout(finish, time + 200);
  };

  // Lay the circles out afresh, turning there if `way` is given, then call `done`.
  const draw = (way, done) => {
    run++;
    settle();
    layout();
    // Have the photos ready for opening their pages.
    for (const n of open.near) if (n.el.dataset.photo) new Image().src = n.el.dataset.photo;
    if (!way || still.matches) {
      paint(1);
      if (done) done();
      return;
    }
    for (const n of nodes) n.from = n.at;
    animate(800, p => paint(smooth(p), way), done);
  };

  // Fetch a page of this site and lay it out, unseen, over the diagram. `sheet`
  // is set once its menu can be measured.
  let sheet = null;
  const pause = time => new Promise(ok => setTimeout(ok, time));
  const bring = async href => {
    const reply = await fetch(href);
    if (!reply.ok) throw new Error(reply.status);
    const page = new DOMParser().parseFromString(await reply.text(), 'text/html'), body = page.body;
    // Read this way, a page's fallbacks for browsers without scripts would show.
    for (const el of body.querySelectorAll('noscript')) el.remove();
    const div = document.createElement('div');
    div.className = body.className + ' sheet';
    div.inert = true;
    let inside = div, doc = document;
    // A page with its own look, such as Japan, goes in a frame to keep it.
    if (!page.querySelector('link[href$="/assets/site.css"]')) {
      const frame = document.createElement('iframe');
      frame.style.cssText = 'display:block;border:0;width:100%;height:100%';
      frame.src = href;
      div.append(frame);
      document.body.append(div);
      // Its styles are in once its script, at the end, has run.
      do await pause(20); while (frame.contentDocument.URL === 'about:blank' || frame.contentDocument.readyState === 'loading');
      inside = doc = frame.contentDocument;
    } else {
      div.append(...body.children);
      document.body.append(div);
    }
    // Wait for the lettering, and a moment for the pictures at the top.
    const seen = [...inside.querySelectorAll('img:not([loading=lazy])')].map(i => i.decode().catch(() => {}));
    await Promise.race([Promise.all([doc.fonts.ready, ...seen]), pause(600)]);
    const chain = inside.querySelector('.chain');
    if (chain) sheet = { div, chain };
  };

  // The photo in a circle grows behind the others until its page covers it.
  const grow = n => {
    if (!n.el.dataset.photo) return;
    const w = nav.clientWidth, h = nav.clientHeight, R = Math.min(w, h) * 0.46, [x, y] = n.on, r = Math.max(n.now[2], 1);
    const photo = document.createElement('div');
    photo.className = 'glow';
    photo.style.cssText = n.el.style.cssText + `;width:${2 * R}px;height:${2 * R}px;left:${w / 2 - R}px;top:${h / 2 - R}px`;
    document.body.append(photo);
    photo.animate([
      { transform: `translate(${x - w / 2}px,${y - h / 2}px) scale(${r / R})`, opacity: 0 },
      { opacity: 1, offset: 0.3 },
      { transform: 'none', opacity: 1 },
    ], { duration: 1100, easing: 'cubic-bezier(.4,0,.3,1)', fill: 'forwards' });
  };

  // The circles swing round to become the menu at the top of the page.
  const form = done => {
    const { div, chain } = sheet, look = getComputedStyle(chain), spots = {};
    for (const a of chain.querySelectorAll('a')) {
      const box = a.getBoundingClientRect(), dot = getComputedStyle(a, '::before'), r = parseFloat(dot.width) / 2;
      spots[a.dataset.id || 'home'] = [box.left + box.width / 2, box.top + parseFloat(dot.top) + r, r];
    }
    chain.style.opacity = 0;
    settle();
    const spot = n => spots[n === root ? 'home' : n.el.id];
    for (const n of nodes) {
      n.from = n.at;
      // Anything the menu doesn't show goes into the circle it belongs to.
      n.to = spot(n) || [...spot(n.parent).slice(0, 2), 0];
    }
    nav.classList.add('moving', 'unfold', 'forming');
    for (const [ours, theirs] of [['--bg', '--m-bg'], ['--shade', '--m-home'], ['--line', '--m-ring'], ['--faint', '--m-line']]) {
      nav.style.setProperty(ours, look.getPropertyValue(theirs));
    }
    nav.style.setProperty('--thick', '1px');
    animate(1100, p => {
      bend = smooth(p);
      loose = 1 - bend;
      shift(bend, TURN * 2);
      nav.style.setProperty('--label', Math.max(0, 1 - p * 4));
      div.style.opacity = smooth(Math.min(1, Math.max(0, (p - 0.3) / 0.6)));
    }, () => animate(220, p => {
      chain.style.opacity = p;
      nav.style.opacity = 1 - p;
    }, done));
  };

  // Open a circle's page. `page` is its page, if already on its way.
  const enter = async (n, page = bring(n.el.href).catch(() => {})) => {
    leaving = true;
    nav.classList.add('over');
    grow(n);
    // Give a slow page a moment longer; failing that, just open it.
    await Promise.race([page, pause(2000)]);
    if (!leaving) return;
    const leave = () => { location.href = n.el.href; };
    if (sheet) form(leave);
    else leave();
  };

  // The circles are the way from here to a page; leave the browser's fade, which
  // menu.css asks for between inner pages, out of it.
  addEventListener('pageswap', e => e.viewTransition?.skipTransition());

  // Clockwise on the way in, anticlockwise on the way back.
  const go = n => {
    const way = n === root ? -1 : 1;
    if (n === open) return;
    open = n;
    draw(way);
  };
  const wanted = () => {
    const n = nodes.find(n => n.el.id && '#' + n.el.id === location.hash);
    return n && n.near.length > 1 ? n : root;
  };

  // Arriving from an inner page's menu (see back.js): the menu's small circles
  // are already a diagram, so grow them into this one as the old page fades.
  const unfold = () => {
    let page = null;
    try {
      page = JSON.parse(sessionStorage.getItem('from'));
      sessionStorage.removeItem('from');
    } catch { /* nothing usable was left behind */ }
    const chosen = nodes.find(n => n.el.id && '#' + n.el.id === location.hash);
    const leaf = chosen && chosen.near.length < 2 ? chosen : null;
    if (leaf) {
      open = leaf.parent;
      history.replaceState(null, '', location.pathname + (open === root ? '' : '#' + open.el.id));
      draw();
    }
    if (!page || !page.dots) return;
    if (still.matches) {
      if (leaf) location.href = leaf.el.href;
      return;
    }

    const dotOf = n => page.dots[n === root ? 'home' : n.el.id];
    for (const n of nodes) n.from = dotOf(n) || [...dotOf(n.parent).slice(0, 2), 0];

    const old = document.createElement('div');
    old.className = page.look + ' sheet under';
    old.inert = true;
    old.innerHTML = page.html;
    document.body.append(old);
    // Keep the page where it was scrolled to, even before its pictures load.
    old.firstElementChild.style.marginTop = -page.scroll + 'px';
    const fade = p => { old.style.opacity = Math.max(0, 1 - p * 2.5); };
    fade(0);

    // On the way to a page with nothing inside it, the diagram opens only briefly
    // before it forms the new page's menu.
    let ready;
    if (leaf) {
      leaving = true;
      ready = bring(leaf.el.href).catch(() => {});
    }
    nav.classList.add('unfold');
    const step = p => { bend = 1 - smooth(p); paint(smooth(p), 0); fade(p); };
    step(0);
    animate(leaf ? 750 : 1000, step, () => {
      nav.classList.remove('unfold');
      old.remove();
      if (leaf) enter(leaf, ready);
    });
  };

  // Between clicks the circles float a little and lean towards the mouse. They
  // can also be pulled about and thrown: each one hangs on a loose spring.
  let mouse = null, threw = false, before = 0, calm = 0;
  const float = now => {
    const dt = Math.min(0.033, (now - before) / 1000), t = now / 1000;
    before = now;
    // Settle down before opening a page, and start from rest.
    calm += ((leaving ? 0 : 1) - calm) * Math.min(1, dt * (leaving ? 9 : 1.5));
    const size = Math.min(nav.clientWidth, nav.clientHeight);
    const spring = (n, i) => {
      const sway = size * (n.host ? 0.001 : n === open ? 0.002 : 0.005);
      let x = Math.sin(t * 0.38 + i * 2.4) * sway, y = Math.cos(t * 0.31 + i * 1.7) * sway;
      if (mouse && !n.host) {
        const dx = mouse[0] - n.at[0], dy = mouse[1] - n.at[1], d = Math.hypot(dx, dy) || 1;
        const lean = Math.min(d * 0.12, size * 0.012) * Math.exp(-d / (size * 0.45)) * (n === open ? 0.4 : 1.6);
        x += dx / d * lean;
        y += dy / d * lean;
      }
      if (held && held.n !== n && n === open) { x += held.n.off[0] * 0.07; y += held.n.off[1] * 0.07; }
      x *= calm;
      y *= calm;
      if (n.host) { x += n.host.off[0]; y += n.host.off[1]; }
      const stiff = n.host ? 160 : 42, drag = n.host ? 22 : leaving ? 13 : 8;
      n.speed[0] += ((x - n.off[0]) * stiff - n.speed[0] * drag) * dt;
      n.speed[1] += ((y - n.off[1]) * stiff - n.speed[1] * drag) * dt;
      n.off[0] += n.speed[0] * dt;
      n.off[1] += n.speed[1] * dt;
    };
    for (const n of nodes) n.swell += ((pointedAt(n) ? 1 : 0) - n.swell) * Math.min(1, dt * 9);
    nodes.forEach((n, i) => { if (!held || !held.pulled || held.n !== n) spring(n, i); });
    show();
    requestAnimationFrame(float);
  };

  nav.addEventListener('pointermove', e => {
    if (e.pointerType === 'mouse') mouse = [e.clientX, e.clientY];
    if (!held || e.pointerId !== held.id) return;
    const dx = e.clientX - held.x, dy = e.clientY - held.y;
    if (!held.pulled) {
      if (Math.hypot(dx, dy) < 7 || leaving) return;
      held.pulled = threw = true;
      held.n.el.setPointerCapture(e.pointerId);
    }
    const { n } = held, gap = Math.max(8, e.timeStamp - held.time) / 1000;
    const to = [held.from[0] + dx, held.from[1] + dy];
    n.speed = n.speed.map((v, i) => v * 0.4 + (to[i] - n.off[i]) / gap * 0.6);
    n.off = to;
    held.time = e.timeStamp;
  });
  document.documentElement.addEventListener('pointerleave', () => { mouse = null; });
  nav.addEventListener('pointerdown', e => {
    const n = byEl.get(e.target.closest('a'));
    if (!n || n.kind !== 'bud' || still.matches || leaving || e.button) return;
    held = { n, id: e.pointerId, x: e.clientX, y: e.clientY, from: [...n.off], time: e.timeStamp, pulled: false };
  });
  const release = e => {
    if (!held || e.pointerId !== held.id) return;
    const { n } = held;
    if (held.pulled) {
      // Held still before letting go: just drop it.
      if (e.timeStamp - held.time > 80) n.speed = [0, 0];
      const fast = Math.hypot(...n.speed);
      if (fast > 2600) n.speed = n.speed.map(v => v * 2600 / fast);
    }
    held = null;
    setTimeout(() => { threw = false; });   // after the click that follows
  };
  nav.addEventListener('pointerup', release);
  nav.addEventListener('pointercancel', release);
  nav.addEventListener('dragstart', e => e.preventDefault());
  // Letting go of a circle is not a click on it.
  nav.addEventListener('click', e => {
    if (!threw) return;
    e.preventDefault();
    e.stopPropagation();
  }, true);

  nav.addEventListener('click', e => {
    const n = byEl.get(e.target.closest('a'));
    if (!n || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (leaving) return e.preventDefault();
    if (n === open) return e.preventDefault();
    if ('spin' in n.el.dataset) return;   // spin.js takes these out of the site
    e.preventDefault();
    if (n === root || n.near.length > 1) {
      history.pushState(null, '', n === root ? location.pathname : '#' + n.el.id);
      go(n);
    } else if (still.matches) {
      location.href = n.el.href;
    } else {
      enter(n);
    }
  });
  addEventListener('popstate', () => { if (!leaving) go(wanted()); });
  addEventListener('resize', () => { if (!leaving) draw(); });
  // The Back button can restore this page just as it was left.
  addEventListener('pageshow', e => {
    if (!e.persisted) return;
    leaving = false;
    for (const el of document.querySelectorAll('.sheet,.glow')) el.remove();
    sheet = null;
    bend = 0;
    loose = 1;
    nav.classList.remove('over', 'unfold', 'forming');
    nav.removeAttribute('style');
    open = wanted();
    draw();
  });
  nav.classList.add('live');
  open = wanted();
  draw();
  unfold();
  if (!still.matches) requestAnimationFrame(now => { before = now; float(now); });
  else for (const type of ['pointerover', 'pointerout', 'focusin', 'focusout']) {
    nav.addEventListener(type, () => requestAnimationFrame(() => {
      for (const n of nodes) n.swell = pointedAt(n) ? 1 : 0;
      show();
    }));
  }
}
