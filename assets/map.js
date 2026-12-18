// The front-page circles. The nested list in index.html is a tree; whichever
// circle is open sits in the middle, its neighbours are linked around it, and
// their neighbours show as small dots.
{
  const nav = document.getElementById('map');
  const nodes = [...nav.querySelectorAll('a')].map(el => ({ el, near: [], label: el.textContent }));
  const byEl = new Map(nodes.map(n => [n.el, n]));
  for (const n of nodes) {
    const up = n.el.parentElement.parentElement.closest('li');
    n.parent = up ? byEl.get(up.querySelector('a')) : null;
    if (n.parent) { n.near.push(n.parent); n.parent.near.push(n); }
  }
  const root = nodes[0];
  let open = root, orbit, leaving = false;

  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('aria-hidden', 'true');
  nav.prepend(svg);
  for (const n of nodes) if (n.parent) {
    n.line = document.createElementNS(svg.namespaceURI, 'line');
    svg.append(n.line);
  }

  // Decide where a circle should end up and what it shows there.
  const put = (n, x, y, r, kind) => {
    const { el } = n;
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
    const dr = r * 0.14, reach = r * 1.35 + dr;       // dots, and how far out they sit
    const small = r * 0.32;                           // the home circle when a section is open
    const cx = w / 2, cy = h / 2, edge = reach + dr + 8;
    let rx = cx - edge, ry = cy - edge;
    rx = Math.min(rx, ry * 1.5);
    ry = Math.min(ry, rx * 1.5);
    orbit = { cx, cy, rx, ry };
    for (const n of nodes) n.seen = false;
    put(open, cx, cy, open === root ? Math.max(R * 0.8, 47) : R, 'centre');
    open.near.forEach((n, i) => {
      let turn = i * 2 * Math.PI / count;
      // In a busy section, leave room beside the home circle for its label.
      if (open !== root && count > 4 && i) turn = 1.5 + (i - 1) * (2 * Math.PI - 2.25) / (count - 2);
      const t = -Math.PI * 0.72 + turn;
      const dx = Math.cos(t) * rx, dy = Math.sin(t) * ry, a = Math.atan2(dy, dx);
      const size = n === root ? small : r, out = reach - r + size;
      put(n, cx + dx, cy + dy, size, 'bud');
      const dots = n.near.filter(m => m !== open);
      dots.forEach((m, j) => {
        const b = a + (j - (dots.length - 1) / 2) * (n === root ? 0.6 : 0.34);
        put(m, cx + dx + Math.cos(b) * out, cy + dy + Math.sin(b) * out, n === root ? dr * 0.75 : dr, 'dot');
      });
    });
    // Anything further away waits, hidden, inside the circle it buds from.
    for (const n of nodes) if (!n.seen) {
      const at = n.parent && n.parent.seen ? n.parent : open;
      put(n, at.to[0], at.to[1], 0, 'off');
    }
  };

  // Put every circle and line on the screen where `at` says.
  const show = () => {
    for (const n of nodes) {
      const [x, y, r] = n.at, s = n.el.style;
      s.setProperty('--d', 2 * r + 'px');
      s.setProperty('--x', x - r + 'px');
      s.setProperty('--y', y - r + 'px');
    }
    for (const n of nodes) if (n.line) {
      const [x1, y1] = n.parent.at, [x2, y2] = n.at;
      for (const [k, v] of Object.entries({ x1, y1, x2, y2 })) n.line.setAttribute(k, v);
    }
  };

  // Draw the circles and lines part of the way (0 to 1) to where they are going.
  // The old layout turns gently as it leaves and the new one turns the same way
  // as it arrives. `way` is 1 for clockwise, -1 for anticlockwise.
  const TURN = 0.6;   // how far, in radians: about 35 degrees
  const paint = (p, way = 1) => {
    const { cx, cy, rx, ry } = orbit;
    // Turn a point about the middle, along the ellipse the buds sit on.
    const turned = ([x, y], a) => {
      const u = (x - cx) / rx, v = (y - cy) / ry, cos = Math.cos(a), sin = Math.sin(a);
      return [cx + rx * (u * cos - v * sin), cy + ry * (u * sin + v * cos)];
    };
    nav.classList.toggle('moving', p < 1);
    nav.style.setProperty('--label', Math.max(0, (p - 0.65) / 0.35));
    for (const n of nodes) {
      let [x, y, r] = n.to;
      if (p < 1) {
        const a = turned(n.from, way * TURN * p), b = turned(n.to, way * TURN * (p - 1));
        x = a[0] + (b[0] - a[0]) * p;
        y = a[1] + (b[1] - a[1]) * p;
        r = n.from[2] + (r - n.from[2]) * p;
      }
      n.at = [x, y, r];
    }
    show();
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
    layout();
    // Have the photos ready for zooming into.
    for (const n of open.near) if (n.el.dataset.photo) new Image().src = n.el.dataset.photo;
    if (!way || still.matches) {
      paint(1);
      if (done) done();
      return;
    }
    for (const n of nodes) n.from = n.at;
    animate(800, p => paint(smooth(p), way), done);
  };

  // Fetch a page of this site and lay it out, unseen, over the diagram.
  let sheet = null;
  const bring = async href => {
    const reply = await fetch(href);
    if (!reply.ok) throw new Error(reply.status);
    const page = new DOMParser().parseFromString(await reply.text(), 'text/html'), body = page.body;
    const div = document.createElement('div');
    div.className = body.className + ' sheet';
    div.inert = true;
    // A page with its own look, such as Japan, goes in a frame to keep it.
    if (!page.querySelector('link[href$="/assets/site.css"]')) {
      const frame = document.createElement('iframe');
      frame.style.cssText = 'display:block;border:0;width:100%;height:100%';
      const loaded = new Promise(ok => { frame.onload = ok; });
      frame.src = href;
      div.append(frame);
      document.body.append(div);
      await loaded;
      sheet = div;
      return;
    }
    div.append(...body.children);
    document.body.append(div);
    sheet = div;
    await Promise.all([...div.querySelectorAll('img')].map(i => i.decode().catch(() => {})));
  };

  // A camera on one circle. `zoom` goes from 0, the whole diagram, to 1, that
  // circle filling the screen; `sight` from 0 to 1 fades its page into view.
  const cameraOn = n => {
    const w = nav.clientWidth, h = nav.clientHeight;
    const from = nodes.map(m => m.at), [tx, ty, tr] = n.at;
    const grow = Math.min(w, h) * 0.46 / tr;
    n.el.classList.add('target');
    return (zoom, sight) => {
      const k = grow ** (zoom + 0.12 * sight);   // keep drifting in during the fade
      const x = tx + (w / 2 - tx) * zoom, y = ty + (h / 2 - ty) * zoom;
      nodes.forEach((m, i) => {
        const [mx, my, mr] = from[i];
        m.at = [x + (mx - tx) * k, y + (my - ty) * k, mr * k];
      });
      show();
      nav.style.setProperty('--zoom', zoom);
      if (sheet) sheet.style.opacity = sight;
    };
  };

  // Zoom into a circle, then fade its page into sight.
  const enter = (n, also) => {
    const leave = () => { location.href = n.el.href; };
    if (still.matches) return leave();
    leaving = true;
    const page = bring(n.el.href).catch(() => {});
    const camera = cameraOn(n);
    animate(900, p => { camera(smooth(p), 0); if (also) also(p); }, async () => {
      // Give a slow page a moment longer; failing that, just open it.
      await Promise.race([page, new Promise(ok => setTimeout(ok, 1200))]);
      if (!leaving) return;
      if (!sheet) return leave();
      animate(800, p => camera(1, smooth(p)), leave);
    });
  };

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
    if (leaf) history.replaceState(null, '', location.pathname);
    if (!page || !page.dots) return;
    if (still.matches) return leaf && enter(leaf);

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

    if (leaf) {
      // Nothing to unfold: its circle grows until its page appears.
      for (const n of nodes) n.at = n.from;
      show();
      return enter(leaf, p => { fade(p); if (p === 1) old.remove(); });
    }
    nav.classList.add('unfold');
    const step = p => { paint(smooth(p), 0); fade(p); };
    step(0);
    animate(1000, step, () => {
      nav.classList.remove('unfold');
      old.remove();
    });
  };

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
    if (sheet) sheet.remove();
    sheet = null;
    nav.style.setProperty('--zoom', 0);
    open = wanted();
    draw();
  });
  nav.classList.add('live');
  open = wanted();
  draw();
  unfold();
}
