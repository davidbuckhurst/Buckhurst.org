// A fractal to zoom in to. Moving shows the last picture, stretched to fit, until the
// new one has been worked out: first a rough one for any gaps, then the real one, piece
// by piece from the middle. The address keeps the place (#x,y,zoom), to link to.
{
  const box = document.querySelector('.fractal'), stage = box.querySelector('.stage');
  const canvas = box.querySelector('canvas'), pen = canvas.getContext('2d');
  const choice = box.querySelector('select'), reading = box.querySelector('.reading');
  const [out, into, all] = ['out', 'in', 'all'].map(z => box.querySelector(`[data-zoom=${z}]`));
  const still = matchMedia('(prefers-reduced-motion: reduce)');

  const { equation } = box.dataset;
  const [startX, startY, startWide, startTall] = ['x', 'y', 'wide', 'tall'].map(d => +box.dataset[d]);
  const DEEPEST = 1e12;   // much further and neighbouring dots are too close for the browser's numbers to tell apart
  const PIECE = 128, ROUGH = 8;

  // The place on show: its middle, and how many times larger than the whole fractal.
  const start = { x: startX, y: startY, zoom: 1 };
  let view = start;
  // How many dots of a picture there are to 1 in the fractal's own numbers.
  const scale = (v, wide, high) => Math.min(wide / startWide, high / startTall) * v.zoom;
  const clamp = (n, low, high) => Math.max(low, Math.min(high, n));

  // The last picture, and the place it shows.
  const last = document.createElement('canvas'), lastPen = last.getContext('2d');
  let lastView = null, fresh = false;   // whether the page's picture has more in it than that
  const keep = () => {
    if (!fresh) return;
    last.width = canvas.width;
    last.height = canvas.height;
    lastPen.drawImage(canvas, 0, 0);
    lastView = view;
    fresh = false;
  };
  const stretch = () => {
    pen.clearRect(0, 0, canvas.width, canvas.height);
    if (!lastView) return;
    const k = scale(view, canvas.width, canvas.height), was = scale(lastView, last.width, last.height);
    const wide = last.width * k / was, high = last.height * k / was;
    if (Math.max(wide, high) > 1e6 || Math.min(wide, high) < 1) return;
    pen.drawImage(last, canvas.width / 2 + (lastView.x - view.x) * k - wide / 2, canvas.height / 2 - (lastView.y - view.y) * k - high / 2, wide, high);
  };

  // The workers, and the pieces of the current picture still to be handed out.
  let job = 0, queue = [], left = 0, total = 0, broken = false;
  const rough = document.createElement('canvas'), roughPen = rough.getContext('2d');
  let roughLeft = 0;
  const workers = Array.from({ length: clamp((navigator.hardwareConcurrency || 4) - 1, 1, 16) }, () => {
    const worker = new Worker(box.dataset.worker);
    worker.onmessage = ({ data }) => {
      worker.busy = false;
      if (data.job === job) paint(data);
      feed();
    };
    worker.onerror = () => { broken = true; tell(); };
    return worker;
  });
  const feed = () => {
    for (const worker of workers) {
      if (worker.busy || !queue.length) continue;
      const piece = queue.shift(), size = piece.rough ? ROUGH : 1;
      worker.busy = true;
      worker.postMessage({
        job, piece, equation, x: view.x, y: view.y,
        step: size / scale(view, canvas.width, canvas.height),
        // Closer in, points near the edge take longer to escape.
        limit: Math.round(300 + 40 * Math.log2(view.zoom) ** 1.25),
      });
    }
  };
  const paint = ({ piece, dots }) => {
    const picture = new ImageData(new Uint8ClampedArray(dots), piece.wide, piece.high);
    if (piece.rough) {
      roughPen.putImageData(picture, piece.left + rough.width / 2, piece.top + rough.height / 2);
      if (--roughLeft) return;
      // Behind whatever is there already.
      pen.globalCompositeOperation = 'destination-over';
      pen.drawImage(rough, (canvas.width - rough.width * ROUGH) / 2, (canvas.height - rough.height * ROUGH) / 2, rough.width * ROUGH, rough.height * ROUGH);
      pen.globalCompositeOperation = 'source-over';
    } else {
      pen.putImageData(picture, piece.left + canvas.width / 2, piece.top + canvas.height / 2);
      left--;
    }
    fresh = true;
    tell();
  };
  const cut = (wide, high, rough) => {
    const pieces = [];
    for (let y = 0; y < high; y += PIECE) for (let x = 0; x < wide; x += PIECE) {
      pieces.push({ rough, left: x - wide / 2, top: y - high / 2, wide: Math.min(PIECE, wide - x), high: Math.min(PIECE, high - y) });
    }
    const far = p => Math.hypot(p.left + p.wide / 2, p.top + p.high / 2);
    return pieces.sort((a, b) => far(a) - far(b));
  };
  const render = () => {
    clearTimeout(waiting);
    job++;
    // Even numbers, so that the middle falls between two dots.
    rough.width = Math.ceil(canvas.width / ROUGH / 2) * 2;
    rough.height = Math.ceil(canvas.height / ROUGH / 2) * 2;
    const first = cut(rough.width, rough.height, true), rest = cut(canvas.width, canvas.height, false);
    roughLeft = first.length;
    left = total = rest.length;
    queue = [...first, ...rest];
    feed();
    tell();
    // As many decimal places as this zoom needs.
    const places = clamp(Math.ceil(Math.log10(scale(view, canvas.width, canvas.height))) + 1, 0, 17);
    const at = view.zoom === 1 && view.x === startX && view.y === startY ? '' : `#${+view.x.toFixed(places)},${+view.y.toFixed(places)},${+view.zoom.toPrecision(4)}`;
    if (at !== location.hash) history.replaceState(null, '', at || location.pathname);
  };

  const tell = () => {
    const zoom = view.zoom < 1e6 ? (+view.zoom.toPrecision(3)).toLocaleString('en-GB') : view.zoom.toLocaleString('en-GB', { notation: 'compact', compactDisplay: 'long', maximumSignificantDigits: 3 });
    const done = left ? `, ${Math.floor(100 * (1 - left / total))}% drawn` : '';
    reading.textContent = broken ? 'Sorry, the fractal could not be drawn.' : `${canvas.width} × ${canvas.height}, zoom ${zoom}×${done}`;
    into.disabled = view.zoom >= DEEPEST;
    out.disabled = view.zoom <= 1;
    all.disabled = view.zoom === 1 && view.x === startX && view.y === startY;
  };

  // Go somewhere: at once if `now`, or once the moving stops.
  let waiting = 0, frame = 0;
  const show = (to, now) => {
    keep();
    job++;   // anything still being worked out is for the old place
    queue = [];
    left = 0;
    view = {
      x: clamp(to.x, startX - startWide, startX + startWide),
      y: clamp(to.y, startY - startTall, startY + startTall),
      zoom: clamp(to.zoom, 1, DEEPEST),
    };
    frame ||= requestAnimationFrame(() => { frame = 0; if (!fresh) stretch(); });
    clearTimeout(waiting);
    if (now) {
      cancelAnimationFrame(frame);
      frame = 0;
      stretch();
      render();
    } else {
      waiting = setTimeout(() => show(view, true), 120);
      tell();
    }
  };
  // Zoom by `times`, keeping the point under x, y (in the page's pixels, from the middle) where it is.
  const zoomAt = (from, times, x, y) => {
    const zoom = clamp(from.zoom * times, 1, DEEPEST);
    const was = scale(from, stage.clientWidth, stage.clientHeight), k = scale({ zoom }, stage.clientWidth, stage.clientHeight);
    return { x: from.x + x / was - x / k, y: from.y - y / was + y / k, zoom };
  };
  let run = 0;
  const glide = (times, x = 0, y = 0) => {
    const id = ++run, from = view;
    if (still.matches) return show(zoomAt(from, times, x, y), true);
    let began;
    const tick = now => {
      if (id !== run) return;
      began ??= now;
      const p = Math.min(1, (now - began) / 350);
      show(zoomAt(from, times ** (p * (2 - p)), x, y), p === 1);
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };
  const slide = (from, x, y) => {
    const k = scale(from, stage.clientWidth, stage.clientHeight);
    return { x: from.x - x / k, y: from.y + y / k, zoom: from.zoom };
  };
  const again = () => { run++; show(start, true); };

  // Where a pointer is, from the middle.
  const spot = e => {
    const r = stage.getBoundingClientRect();
    return [e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2];
  };
  stage.addEventListener('wheel', e => {
    e.preventDefault();
    run++;
    const turn = clamp(e.deltaY * (e.deltaMode ? 16 : 1), -240, 240);
    show(zoomAt(view, Math.exp(-turn * (e.ctrlKey ? 0.01 : 0.002)), ...spot(e)));
  }, { passive: false });

  // One finger or the mouse drags, two pinch, and a click zooms in.
  const held = new Map();
  let moved = false, from = null;
  // The middle of what is held down, and how far apart.
  const grip = () => {
    const p = [...held.values()], n = p.length;
    return { x: p.reduce((s, q) => s + q[0], 0) / n, y: p.reduce((s, q) => s + q[1], 0) / n, gap: n > 1 ? Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]) : 0 };
  };
  const take = () => { from = held.size ? { ...grip(), view } : null; };
  canvas.addEventListener('pointerdown', e => {
    if (e.button || held.size === 2) return;
    run++;
    moved = held.size > 0;
    held.set(e.pointerId, spot(e));
    canvas.setPointerCapture(e.pointerId);
    take();
  });
  canvas.addEventListener('pointermove', e => {
    if (!held.has(e.pointerId)) return;
    held.set(e.pointerId, spot(e));
    const now = grip();
    if (!moved && Math.hypot(now.x - from.x, now.y - from.y) < 6) return;
    moved = true;
    stage.classList.add('held');
    const to = slide(from.view, now.x - from.x, now.y - from.y);
    show(from.gap ? zoomAt(to, now.gap / from.gap, now.x, now.y) : to);
  });
  const drop = e => {
    if (!held.delete(e.pointerId)) return;
    stage.classList.toggle('held', held.size > 0 && moved);
    if (!moved && e.type === 'pointerup') glide(3, ...spot(e));
    take();
  };
  canvas.addEventListener('pointerup', drop);
  canvas.addEventListener('pointercancel', drop);

  into.addEventListener('click', () => glide(3));
  out.addEventListener('click', () => glide(1 / 3));
  all.addEventListener('click', again);
  canvas.addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const by = Math.min(stage.clientWidth, stage.clientHeight) / 6;
    const way = { ArrowLeft: [by, 0], ArrowRight: [-by, 0], ArrowUp: [0, by], ArrowDown: [0, -by] }[e.key];
    if (way) { run++; show(slide(view, ...way)); }
    else if (e.key === '+' || e.key === '=') glide(3);
    else if (e.key === '-') glide(1 / 3);
    else if (e.key === '0') again();
    else return;
    e.preventDefault();
  });

  // The resolution is the shorter side of the picture. The longer one follows the space on the page.
  const fit = () => {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    const k = choice.value / Math.min(w, h), wide = Math.round(w * k / 2) * 2, high = Math.round(h * k / 2) * 2;
    if (wide === canvas.width && high === canvas.height) return;
    keep();
    canvas.width = wide;
    canvas.height = high;
    show(view, true);
  };
  choice.addEventListener('change', fit);

  // The place in the address, if there is one.
  const read = () => {
    const [x, y, zoom] = location.hash.slice(1).split(',').map(Number);
    return zoom > 0 && isFinite(x) && isFinite(y) && isFinite(zoom) ? { x, y, zoom } : start;
  };
  addEventListener('hashchange', () => { run++; show(read(), true); });
  view = read();
  canvas.width = canvas.height = 0;
  new ResizeObserver(fit).observe(stage);
}
