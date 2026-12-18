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
  let open = root;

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
    el.tabIndex = reachable ? 0 : -1;
    if (reachable) el.removeAttribute('aria-hidden');
    else el.setAttribute('aria-hidden', 'true');
    const span = el.firstElementChild;
    span.textContent = n.label;
    if (kind === 'centre' && n !== root) {
      const all = document.createElement('small');
      all.textContent = 'See all';
      span.append(all);
    }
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
      put(n, at.to[0], at.to[1], 1, 'off');
    }
  };

  // Draw the circles and lines part of the way (0 to 1) to where they are going.
  const paint = p => {
    for (const n of nodes) {
      n.at = n.to.map((v, i) => n.from[i] + (v - n.from[i]) * p);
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

  let run = 0;
  const draw = animate => {
    const id = ++run;
    layout();
    if (animate !== true || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      for (const n of nodes) n.from = n.to;
      return paint(1);
    }
    for (const n of nodes) n.from = n.at;
    const start = performance.now(), time = 600;
    const tick = now => {
      if (id !== run) return;
      const p = Math.min(1, Math.max(0, (now - start) / time));
      paint(1 - (1 - p) ** 3);
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    // Browsers pause animation frames in hidden tabs, so make sure it finishes.
    setTimeout(() => { if (id === run) { run++; paint(1); } }, time + 100);
  };

  const fromHash = animate => {
    const n = nodes.find(n => n.el.id && '#' + n.el.id === location.hash);
    open = n && n.near.length > 1 ? n : root;
    draw(animate);
  };

  nav.addEventListener('click', e => {
    const n = byEl.get(e.target.closest('a'));
    if (!n || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (n === open) { if (n === root) e.preventDefault(); return; }
    if (n !== root && n.near.length < 2) return;
    e.preventDefault();
    history.pushState(null, '', n === root ? location.pathname : '#' + n.el.id);
    open = n;
    draw(true);
  });
  addEventListener('popstate', () => fromHash(true));
  addEventListener('resize', () => draw());
  nav.classList.add('live');
  fromHash();
}
