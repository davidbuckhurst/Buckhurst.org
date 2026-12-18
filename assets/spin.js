// Links marked data-spin open a game with a flourish, and end in black as it
// loads. The attribute's value, set by `exit` in an item's front
// matter, picks the flourish: spin, numbers, pixels, brush or shutdown.
{
  const RINGS = 16;
  const page = document.getElementById('map') || document.body;
  let canvas = null;

  const part = (p, from, to) => Math.min(1, Math.max(0, (p - from) / (to - from)));
  const smooth = p => p * p * (3 - 2 * p);
  // The same scatter every time, so a frame depends only on how far along it is.
  const chance = i => { const n = Math.sin(i * 127.1 + 11.7) * 43758.5453; return n - Math.floor(n); };

  const reset = () => {
    if (!canvas) return;
    canvas.remove();
    canvas = null;
    page.style.transform = page.style.transformOrigin = page.style.opacity = '';
    document.documentElement.style.overflow = '';
  };

  // Each flourish gets the canvas, the window's size, the clicked link's middle
  // and half-width, and returns how to draw itself at p, from 0 to 1.
  const exits = {};

  // Towerfall: the page whirls into the link, which opens into a tunnel of rings.
  exits.spin = ({ ctx, w, h, far, x0, y0, r0, line, origin }) => {
    const r1 = Math.min(w, h) * 0.14;
    origin(x0, y0);

    // A ring broken into arcs, so that its turning can be seen.
    const ring = (x, y, r, arcs, angle, width, alpha) => {
      const step = 2 * Math.PI / arcs;
      ctx.lineWidth = width;
      ctx.globalAlpha = alpha;
      for (let i = 0; i < arcs; i++) {
        ctx.beginPath();
        ctx.arc(x, y, r, angle + i * step, angle + (i + 0.72) * step);
        ctx.stroke();
      }
    };

    return p => {
      const pull = part(p, 0, 0.5) ** 3;
      const move = part(p, 0.1, 0.5), ease = move * move * (3 - 2 * move);
      const x = x0 + (w / 2 - x0) * ease, y = y0 + (h / 2 - y0) * ease, r = r0 + (r1 - r0) * ease;
      page.style.transform = `translate(${x - x0}px, ${y - y0}px) rotate(${pull * 720}deg) scale(${1 - pull})`;
      const turn = 22 * p * p;
      ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle = line;
      for (let i = 0; i < RINGS; i++) {
        const born = 0.2 + 0.5 * i / RINGS, q = part(p, born, born + 0.32);
        if (q <= 0 || q >= 1) continue;
        ring(x, y, r * (far / r) ** q, 3 + i % 4, (i % 2 ? -1 : 1) * turn * (1.2 - q * 0.6) + i, 1 + 3 * q, 0.85 - q * 0.45);
      }
      ring(x, y, r, 5, turn * 1.5, 1.5, part(p, 0, 0.08));
      ring(x, y, r * 0.72, 3, -turn * 2, 1.5, part(p, 0.3, 0.45));
      ring(x, y, r * 0.44, 2, turn * 2.5, 1.5, part(p, 0.38, 0.52));

      const dark = part(p, 0.66, 0.97) ** 2;
      if (dark) {
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#000';
        ctx.beginPath();
        ctx.arc(x, y, far * dark, 0, 2 * Math.PI);
        ctx.fill();
      }
    };
  };

  // Numberbonds: pairs that make ten fly out, join up, and close into tens.
  exits.numbers = ({ ctx, w, h, x0, y0, line, shade }) => {
    const cell = Math.min(150, Math.max(92, Math.min(w, h) * 0.2)), r = cell * 0.19;
    const cols = Math.ceil(w / cell), rows = Math.ceil(h / cell);
    const font = getComputedStyle(document.body).fontFamily;
    const bonds = [];
    for (let i = 0; i < cols * rows; i++) {
      const a = Math.floor(chance(i) * 11), tilt = chance(i + 500) * Math.PI;
      bonds.push({
        a, dx: Math.cos(tilt) * cell * 0.27, dy: Math.sin(tilt) * cell * 0.27, wait: chance(i + 900) * 0.12,
        x: (i % cols + 0.5) * w / cols, y: (Math.floor(i / cols) + 0.5) * h / rows,
      });
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const bubble = (x, y, r, text) => {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, 2 * Math.PI);
      ctx.fillStyle = shade;
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = line;
      ctx.font = `300 ${r}px ${font}`;
      ctx.fillText(text, x, y + r * 0.06);
    };
    return p => {
      page.style.opacity = 1 - part(p, 0, 0.3);
      ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle = line;
      ctx.lineWidth = 1;
      for (const b of bonds) {
        const out = 1 - (1 - part(p, b.wait, b.wait + 0.3)) ** 3;
        const shut = part(p, 0.48 + b.wait, 0.6 + b.wait) ** 2;
        const x = x0 + (b.x - x0) * out, y = y0 + (b.y - y0) * out;
        const dx = b.dx * out * (1 - shut), dy = b.dy * out * (1 - shut);
        ctx.globalAlpha = part(out, 0, 0.2);
        if (shut === 1) {
          const pop = part(p, 0.6 + b.wait, 0.68 + b.wait);
          bubble(x, y, r * (1 + 0.45 * Math.sin(pop * Math.PI / 2)), 10);
          continue;
        }
        const join = part(p, 0.3 + b.wait, 0.42 + b.wait);
        ctx.beginPath();
        ctx.moveTo(x - dx, y - dy);
        ctx.lineTo(x - dx + 2 * dx * join, y - dy + 2 * dy * join);
        ctx.stroke();
        bubble(x - dx, y - dy, r * out, b.a);
        bubble(x + dx, y + dy, r * out, 10 - b.a);
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#000';
      for (const b of bonds) {
        const dark = part(p, 0.76 + b.wait, 0.88 + b.wait);
        if (!dark) continue;
        ctx.beginPath();
        ctx.arc(b.x, b.y, cell * 0.75 * smooth(dark), 0, 2 * Math.PI);
        ctx.fill();
      }
    };
  };

  // Northwich: the page breaks up into flickering blocks, in steps, like an old game.
  exits.pixels = ({ ctx, w, h, far, x0, y0 }) => {
    const size = Math.ceil(Math.max(w, h) / 34), cols = Math.ceil(w / size), rows = Math.ceil(h / size);
    const greys = ['#3a3a3a', '#707070', '#272727', '#b4b4b4', '#4c4c4c'];
    return p => {
      const beat = Math.round(p * 36), at = beat / 36;
      ctx.clearRect(0, 0, w, h);
      for (let i = 0; i < cols * rows; i++) {
        const x = i % cols * size, y = Math.floor(i / cols) * size;
        const away = Math.hypot(x + size / 2 - x0, y + size / 2 - y0) / (2 * far);
        const age = at - away * 0.62 - chance(i) * 0.16;
        if (age <= 0) continue;
        ctx.fillStyle = age < 0.17 ? greys[Math.floor(chance(i + beat * 31) * greys.length)] : '#000';
        ctx.fillRect(x, y, size, size);
      }
    };
  };

  // Painted: brush strokes swirl across the page until it is all paint.
  exits.brush = ({ ctx, w, h, far, x0, y0 }) => {
    const gap = Math.min(46, Math.max(30, Math.min(w, h) / 16));
    const swirls = [[0.3, 0.32, 1], [0.74, 0.28, -1], [0.56, 0.78, 1]].map(([x, y, way]) => [x * w, y * h, way]);
    const strokes = [];
    for (let y = -gap, i = 0; y < h + gap; y += gap) for (let x = -gap; x < w + gap; x += gap, i++) {
      let sx = x + chance(i) * gap, sy = y + chance(i + 3000) * gap;
      const from = Math.hypot(sx - x0, sy - y0) / (2 * far), path = [[sx, sy]];
      for (let j = 0; j < 12; j++) {
        let vx = 0.25, vy = 0;
        for (const [cx, cy, way] of swirls) {
          const ax = sx - cx, ay = sy - cy, pull = way / (1 + (ax * ax + ay * ay) / (far * far * 0.12));
          const d = Math.hypot(ax, ay) || 1;
          vx -= ay / d * pull;
          vy += ax / d * pull;
        }
        const d = Math.hypot(vx, vy) || 1;
        path.push([sx += vx / d * gap * 0.3, sy += vy / d * gap * 0.3]);
      }
      const tone = 34 + Math.floor(chance(i + 6000) ** 2 * 150);
      strokes.push({ path, born: from * 0.5 + chance(i + 9000) * 0.12, tone: `rgb(${tone},${tone},${tone})`, width: gap * (0.3 + chance(i + 1200) * 0.4) });
    }
    strokes.sort((a, b) => a.born - b.born);
    ctx.lineCap = ctx.lineJoin = 'round';
    return p => {
      ctx.clearRect(0, 0, w, h);
      ctx.globalAlpha = part(p, 0.2, 0.65);
      ctx.fillStyle = '#161616';
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = 1;
      for (const s of strokes) {
        const drawn = part(p, s.born, s.born + 0.25) * (s.path.length - 1);
        if (!drawn) continue;
        ctx.strokeStyle = s.tone;
        ctx.lineWidth = s.width;
        ctx.beginPath();
        ctx.moveTo(...s.path[0]);
        const whole = Math.floor(drawn);
        for (let j = 1; j <= whole; j++) ctx.lineTo(...s.path[j]);
        if (whole < s.path.length - 1) {
          const [ax, ay] = s.path[whole], [bx, by] = s.path[whole + 1], t = drawn - whole;
          ctx.lineTo(ax + (bx - ax) * t, ay + (by - ay) * t);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = part(p, 0.82, 1);
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, w, h);
    };
  };

  // Breach Terminal: the picture collapses to a line, then a dot, like an old screen.
  exits.shutdown = ({ ctx, w, h, line, origin }) => {
    origin(w / 2, h / 2);
    return p => {
      const flat = smooth(part(p, 0.12, 0.45)), thin = smooth(part(p, 0.5, 0.78)), gone = part(p, 0.8, 0.95);
      const half = Math.max(1.5, h / 2 * (1 - flat)), wide = Math.max(2, w / 2 * (1 - thin));
      page.style.transform = `scale(1, ${Math.max(0.004, 1 - flat)})`;
      ctx.clearRect(0, 0, w, h);
      // A little picture noise before it goes.
      ctx.fillStyle = line;
      for (let i = 0; i < 7; i++) {
        ctx.globalAlpha = 0.1 * part(p, 0, 0.06);
        ctx.fillRect(0, chance(i + Math.round(p * 40) * 13) * h, w, 1 + chance(i + 70) * 5);
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, w, h / 2 - half);
      ctx.fillRect(0, h / 2 + half, w, h);
      ctx.fillRect(0, 0, w / 2 - wide, h);
      ctx.fillRect(w / 2 + wide, 0, w, h);
      ctx.save();
      ctx.globalAlpha = part(flat, 0.5, 1) * (1 - gone);
      ctx.fillStyle = ctx.shadowColor = '#fff';
      ctx.shadowBlur = 24;
      ctx.fillRect(w / 2 - wide, h / 2 - half, 2 * wide, 2 * half);
      ctx.restore();
      if (gone === 1) ctx.fillRect(0, 0, w, h);
    };
  };

  const TIMES = { spin: 1900, numbers: 2300, pixels: 1500, brush: 2000, shutdown: 1200 };

  const go = link => {
    const kind = Object.hasOwn(exits, link.dataset.spin) ? link.dataset.spin : 'spin', time = TIMES[kind];
    const box = link.getBoundingClientRect(), home = page.getBoundingClientRect();
    const w = innerWidth, h = innerHeight, look = getComputedStyle(document.documentElement);
    canvas = document.createElement('canvas');
    canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:9';
    const scale = Math.min(devicePixelRatio || 1, 2);
    canvas.width = w * scale;
    canvas.height = h * scale;
    const ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);
    document.documentElement.append(canvas);
    document.documentElement.style.overflow = 'hidden';
    const paint = exits[kind]({
      ctx, w, h, far: Math.hypot(w, h) / 2 + 20,
      x0: box.left + box.width / 2, y0: box.top + box.height / 2, r0: box.width / 2,
      line: look.getPropertyValue('--ink'), shade: look.getPropertyValue('--bg'),
      origin: (x, y) => { page.style.transformOrigin = `${x - home.left}px ${y - home.top}px`; },
    });

    let left = false;
    const leave = () => {
      if (left || !canvas) return;
      left = true;
      paint(1);
      location.href = link.href;
    };
    let start;
    const tick = now => {
      if (left || !canvas) return;
      start ??= now;
      const p = (now - start) / time;
      if (p >= 1) return leave();
      paint(p);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    // Never strand anyone if the browser pauses animation.
    setTimeout(leave, time + 300);
  };

  document.addEventListener('click', e => {
    const link = e.target.closest('a[data-spin]');
    if (!link || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    e.preventDefault();
    if (!canvas) go(link);
  });
  // Coming back with the Back button can restore the page as it was left.
  addEventListener('pageshow', reset);
}
