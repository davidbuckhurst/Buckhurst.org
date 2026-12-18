// Links marked data-spin leave the site with a flourish: the page whirls into
// the clicked circle, which opens into a tunnel of spinning rings and then
// turns black as the next site loads.
{
  const TIME = 1900, RINGS = 16;
  const page = document.getElementById('map') || document.body;
  let canvas = null;

  const part = (p, from, to) => Math.min(1, Math.max(0, (p - from) / (to - from)));

  const reset = () => {
    if (!canvas) return;
    canvas.remove();
    canvas = null;
    page.style.transform = page.style.transformOrigin = '';
    document.documentElement.style.overflow = '';
  };

  const spin = link => {
    const box = link.getBoundingClientRect(), home = page.getBoundingClientRect();
    const w = innerWidth, h = innerHeight, far = Math.hypot(w, h) / 2 + 20;
    const x0 = box.left + box.width / 2, y0 = box.top + box.height / 2, r0 = box.width / 2;
    const r1 = Math.min(w, h) * 0.14;
    const line = getComputedStyle(document.documentElement).getPropertyValue('--ink');

    canvas = document.createElement('canvas');
    canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:9';
    const scale = Math.min(devicePixelRatio || 1, 2);
    canvas.width = w * scale;
    canvas.height = h * scale;
    const ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);
    document.documentElement.append(canvas);
    document.documentElement.style.overflow = 'hidden';
    page.style.transformOrigin = `${x0 - home.left}px ${y0 - home.top}px`;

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

    const paint = p => {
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
      const p = (now - start) / TIME;
      if (p >= 1) return leave();
      paint(p);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    // Never strand anyone if the browser pauses animation.
    setTimeout(leave, TIME + 300);
  };

  document.addEventListener('click', e => {
    const link = e.target.closest('a[data-spin]');
    if (!link || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    e.preventDefault();
    if (!canvas) spin(link);
  });
  // Coming back with the Back button can restore the page as it was left.
  addEventListener('pageshow', reset);
}
