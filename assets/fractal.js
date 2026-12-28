// A fractal to zoom in to. Moving shows the last picture, stretched to fit. Then the new one
// is worked out in blocks, then blocks half the size, and so on down to single dots, each time
// from the middle. Blocks only go where they are finer than what is there, so it never gets
// rougher: large ones are for new edges and new pages. The address keeps the place (#x,y,zoom).
{
  const box = document.querySelector('.fractal'), stage = box.querySelector('.stage');
  const canvas = box.querySelector('canvas'), pen = canvas.getContext('2d');
  const choice = box.querySelector('select'), reading = box.querySelector('.reading');
  const [out, into, all] = ['out', 'in', 'all'].map(z => box.querySelector(`[data-zoom=${z}]`));
  const still = matchMedia('(prefers-reduced-motion: reduce)');

  const { equation } = box.dataset;
  const [startX, startY, startWide, startTall, DEEPEST] = ['x', 'y', 'wide', 'tall', 'deepest'].map(d => +box.dataset[d]);
  // From here in, neighbouring dots get too close for the browser's ordinary numbers to tell apart,
  // so a fractal that goes deeper than 1e12 is worked out in another way (see fractal-worker.js).
  const DEEP = DEEPEST > 1e12 ? 1e6 : Infinity;

  // Places are kept as whole numbers, standing for themselves divided by 2 to the power BITS.
  // That is about 330 decimal places, enough for a zoom of 1e300.
  const BITS = 1100;
  const exact = n => {
    if (!n) return 0n;
    const up = 52 - Math.floor(Math.log2(Math.abs(n))), half = up >> 1;
    return BigInt(Math.round(n * 2 ** half * 2 ** (up - half))) << BigInt(BITS) >> BigInt(up);
  };
  const plain = b => b > -(1n << 1000n) && b < 1n << 1000n ? Number(b) * 2 ** -550 * 2 ** -550 : Number(b >> 200n) * 2 ** -450 * 2 ** -450;
  const written = (b, places) => {
    const all = (((b < 0n ? -b : b) * 10n ** BigInt(places) >> BigInt(BITS - 1)) + 1n >> 1n).toString().padStart(places + 1, '0');
    const whole = all.slice(0, all.length - places), rest = all.slice(all.length - places).replace(/0+$/, '');
    return (b < 0n && /[1-9]/.test(all) ? '-' : '') + whole + (rest && '.' + rest);
  };
  const parsed = text => {
    const [, minus, whole, rest = ''] = /^(-?)(\d{1,3})(?:\.(\d{1,400}))?$/.exec(text) || [];
    if (!whole) return text && isFinite(text) && Math.abs(text) < 1e3 ? exact(+text) : null;
    const b = (BigInt(whole + rest) << BigInt(BITS)) / 10n ** BigInt(rest.length);
    return minus ? -b : b;
  };

  // The place on show: its middle, and how many times larger than the whole fractal.
  const start = { x: exact(startX), y: exact(startY), zoom: 1 };
  let view = start;
  // How many dots of a picture there are to 1 in the fractal's own numbers.
  const scale = (v, wide, high) => Math.min(wide / startWide, high / startTall) * v.zoom;
  const clamp = (n, low, high) => n < low ? low : n > high ? high : n;

  // How fine the picture is in each CELL by CELL square, counted from the middle: the size of
  // its blocks in dots, which is 1 when finished, or Infinity where there is nothing yet.
  const CELL = 16;
  let detail = null, across = 0, down = 0;
  const cells = (from, to, count) => [Math.max(0, Math.floor(from / CELL) + count / 2), Math.min(count, Math.ceil(to / CELL) + count / 2)];

  // The last picture, and the place it shows.
  const last = document.createElement('canvas'), lastPen = last.getContext('2d');
  let lastView = null, lastDetail = null, lastAcross = 0, lastDown = 0;
  let fresh = false;   // whether the page's picture has more in it than that
  const keep = () => {
    if (!fresh) return;
    last.width = canvas.width;
    last.height = canvas.height;
    lastPen.drawImage(canvas, 0, 0);
    lastView = view;
    [lastDetail, lastAcross, lastDown] = [detail, across, down];
    fresh = false;
  };
  // Where the last picture's middle goes, from this one's, and how much larger it gets.
  const placed = () => {
    if (!lastView) return null;
    const k = scale(view, canvas.width, canvas.height), times = k / scale(lastView, last.width, last.height);
    if (Math.max(last.width, last.height) * times > 1e6 || Math.min(last.width, last.height) * times < 1) return null;
    return { x: plain(lastView.x - view.x) * k, y: -plain(lastView.y - view.y) * k, times };
  };
  const stretch = () => {
    pen.clearRect(0, 0, canvas.width, canvas.height);
    const at = placed();
    if (!at) return;
    const wide = last.width * at.times, high = last.height * at.times;
    pen.drawImage(last, canvas.width / 2 + at.x - wide / 2, canvas.height / 2 + at.y - high / 2, wide, high);
  };
  // How fine that leaves each square: as fine as the roughest part of the last picture in it.
  const carry = () => {
    across = Math.ceil(canvas.width / 2 / CELL) * 2;
    down = Math.ceil(canvas.height / 2 / CELL) * 2;
    detail = new Float64Array(across * down).fill(Infinity);
    const at = placed();
    if (!at) return;
    // The part of the last picture under each column or row, or nothing if it runs off the edge
    // (by more than a dot, as sizes are rounded).
    const under = (count, size, middle, lastSize, lastCount) => Array.from({ length: count }, (_, i) => {
      const from = Math.max((i - count / 2) * CELL, -size / 2), to = Math.min((i + 1 - count / 2) * CELL, size / 2);
      const a = (from - middle) / at.times, b = (to - middle) / at.times, edge = lastSize / 2, spare = 1.5 / at.times;
      if (a < -edge - spare || b > edge + spare) return null;
      const [first, end] = cells(Math.max(a, -edge) + 0.01, Math.min(b, edge) - 0.01, lastCount);
      return [Math.min(first, lastCount - 1), Math.max(end, first + 1)];
    });
    const columns = under(across, canvas.width, at.x, last.width, lastAcross), rows = under(down, canvas.height, at.y, last.height, lastDown);
    rows.forEach((row, j) => row && columns.forEach((column, i) => {
      if (!column) return;
      let worst = 0;
      for (let y = row[0]; y < Math.min(row[1], lastDown); y++) for (let x = column[0]; x < Math.min(column[1], lastAcross); x++) worst = Math.max(worst, lastDetail[y * lastAcross + x]);
      detail[j * across + i] = worst * at.times;
    }));
  };

  // The workers, the size of the blocks being drawn (1 for single dots), the pieces of that pass
  // still to be handed out and to come back, the passes after it, and the dots to go in them all.
  let job = 0, size = 1, queue = [], due = 0, passes = [], left = 0, total = 0, broken = false;
  const tile = document.createElement('canvas'), tilePen = tile.getContext('2d');
  // Deep in: the point worked out exactly, and where it goes once a worker has found out.
  let route = null;
  const fits = (r, bits, limit, half) => r && r.bits >= bits && r.limit >= limit && Math.hypot(plain(view.x - r.x), plain(view.y - r.y)) + half <= r.reach;
  const plan = () => {
    const k = scale(view, canvas.width, canvas.height), half = Math.hypot(canvas.width, canvas.height) / k;
    const bits = Math.ceil(Math.log2(k)) + 64, limit = most(), spare = BigInt(BITS - bits);
    if (!fits(route, bits, limit, half)) route = { x: view.x >> spare << spare, y: view.y >> spare << spare, spare, bits, limit, reach: half * 3 };
  };
  // Closer in, points near the edge take longer to escape.
  const most = () => Math.round(300 + 40 * Math.log2(view.zoom) ** 1.25);
  const workers = Array.from({ length: clamp((navigator.hardwareConcurrency || 4) - 1, 1, 16) }, () => {
    const worker = new Worker(box.dataset.worker);
    worker.onmessage = ({ data }) => {
      worker.busy = false;
      if (data.paths) worker.finding.paths = data.paths;
      else if (data.job === job) paint(data);
      feed();
    };
    worker.onerror = () => { broken = true; tell(); };
    return worker;
  });
  const feed = () => {
    const deep = view.zoom > DEEP, step = 1 / scale(view, canvas.width, canvas.height);
    for (const worker of workers) {
      if (worker.busy || !queue.length) continue;
      if (deep && !route.paths) {
        if (route.asked) return;
        const { x, y, spare, bits, limit } = route;
        route.asked = worker.busy = true;
        worker.finding = route;
        worker.postMessage({ equation, exact: { x: x >> spare, y: y >> spare, bits, limit } });
        return;
      }
      const piece = queue.shift();
      worker.busy = true;
      worker.postMessage({
        job, piece, equation, deep, limit: most(), step: step * size,
        x: plain(deep ? view.x - route.x : view.x), y: plain(deep ? view.y - route.y : view.y),
        ...deep && worker.has !== route && { paths: route.paths, reach: route.reach },
      });
      if (deep) worker.has = route;
    }
  };
  const paint = ({ piece, dots }) => {
    const picture = new ImageData(new Uint8ClampedArray(dots), piece.wide, piece.high);
    const x = piece.left * size + canvas.width / 2, y = piece.top * size + canvas.height / 2;
    const wide = piece.wide * size, high = piece.high * size;
    const [first, end] = cells(piece.left * size, piece.left * size + wide, across), [top, bottom] = cells(piece.top * size, piece.top * size + high, down);
    if (size > 1) {
      tile.width = piece.wide;
      tile.height = piece.high;
      tilePen.putImageData(picture, 0, 0);
      pen.save();
      // Only over what is rougher.
      pen.beginPath();
      for (let j = top; j < bottom; j++) for (let i = first; i < end; i++) {
        if (detail[j * across + i] > size) pen.rect(canvas.width / 2 + (i - across / 2) * CELL, canvas.height / 2 + (j - down / 2) * CELL, CELL, CELL);
      }
      pen.clip();
      pen.imageSmoothingEnabled = false;
      pen.drawImage(tile, x, y, wide, high);
      pen.restore();
    } else pen.putImageData(picture, x, y);
    for (let j = top; j < bottom; j++) for (let i = first; i < end; i++) detail[j * across + i] = size > 1 ? Math.min(size, detail[j * across + i]) : 1;
    left -= piece.wide * piece.high;
    fresh = true;
    // The next pass waits for all of this one, so that a late block can't cover a finer one.
    if (!--due) next();
    tell();
  };
  // How many blocks there are across and down. Even numbers, so that the middle falls between two.
  const blocks = size => [canvas.width, canvas.height].map(n => Math.ceil(n / size / 2) * 2);
  // The pieces of a pass, from the middle out, without those that would make nothing finer.
  // The last pass does them all.
  const pass = size => {
    const [wide, high] = blocks(size), pieces = [];
    const PIECE = size > 1 ? 32 : view.zoom > DEEP ? 64 : 128;   // smaller where they take longer
    const rougher = (left, top, right, bottom) => {
      const [a, b] = cells(left * size, right * size, across), [c, d] = cells(top * size, bottom * size, down);
      for (let j = c; j < d; j++) for (let i = a; i < b; i++) if (detail[j * across + i] > size) return true;
      return false;
    };
    for (let y = Math.floor(-high / 2 / PIECE) * PIECE; y < high / 2; y += PIECE) for (let x = Math.floor(-wide / 2 / PIECE) * PIECE; x < wide / 2; x += PIECE) {
      const left = Math.max(x, -wide / 2), top = Math.max(y, -high / 2), right = Math.min(x + PIECE, wide / 2), bottom = Math.min(y + PIECE, high / 2);
      if (size === 1 || rougher(left, top, right, bottom)) pieces.push({ left, top, wide: right - left, high: bottom - top });
    }
    const far = p => Math.hypot(p.left + p.wide / 2, p.top + p.high / 2);
    return { size, pieces: pieces.sort((a, b) => far(a) - far(b)) };
  };
  const next = () => {
    if (!passes.length) return;
    ({ size, pieces: queue } = passes.shift());
    due = queue.length;
  };
  const render = () => {
    clearTimeout(waiting);
    if (!canvas.width) return;   // not on the page yet: fit will draw it
    job++;
    carry();
    passes = [];
    // Between 24 and 48 blocks along the shorter side to begin with, if there is nothing there.
    for (let s = Math.max(1, 2 ** Math.floor(Math.log2(Math.min(canvas.width, canvas.height) / 24))); s >= 1; s /= 2) passes.push(pass(s));
    passes = passes.filter(p => p.pieces.length);
    left = total = passes.reduce((sum, p) => sum + p.pieces.reduce((n, q) => n + q.wide * q.high, 0), 0);
    next();
    if (view.zoom > DEEP) plan();
    feed();
    tell();
    // As many decimal places as this zoom needs.
    const places = clamp(Math.ceil(Math.log10(scale(view, canvas.width, canvas.height))) + 1, 0, 320);
    const at = view.zoom === 1 && view.x === start.x && view.y === start.y ? '' : `#${written(view.x, places)},${written(view.y, places)},${+view.zoom.toPrecision(4)}`;
    if (at !== location.hash) history.replaceState(null, '', at || location.pathname);
  };

  const tell = () => {
    const [digits, power] = view.zoom.toExponential(2).split('e+');
    const zoom = view.zoom < 1e6 ? (+view.zoom.toPrecision(3)).toLocaleString('en-GB')
      : view.zoom < 9.995e14 ? view.zoom.toLocaleString('en-GB', { notation: 'compact', compactDisplay: 'long', maximumSignificantDigits: 3 })
      : `${+digits} × 10${[...power].map(d => '⁰¹²³⁴⁵⁶⁷⁸⁹'[d]).join('')}`;
    const done = left ? `, ${Math.floor(100 * (1 - left / total))}% drawn` : '';
    reading.textContent = broken ? 'Sorry, the fractal could not be drawn.' : `${canvas.width} × ${canvas.height}, zoom ${zoom}×${done}`;
    into.disabled = view.zoom >= DEEPEST;
    out.disabled = view.zoom <= 1;
    all.disabled = view.zoom === 1 && view.x === start.x && view.y === start.y;
  };

  // Go somewhere: at once if `now`, or once the moving stops.
  let waiting = 0, frame = 0;
  const show = (to, now) => {
    keep();
    job++;   // anything still being worked out is for the old place
    queue = [];
    left = 0;
    view = {
      x: clamp(to.x, exact(startX - startWide), exact(startX + startWide)),
      y: clamp(to.y, exact(startY - startTall), exact(startY + startTall)),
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
    return { x: from.x + exact(x / was - x / k), y: from.y - exact(y / was - y / k), zoom };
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
    return { x: from.x - exact(x / k), y: from.y + exact(y / k), zoom: from.zoom };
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

  // The choices go by the screen's own pixels: a dot for each one, or for a block of them, or
  // four to each, which smooths the edges. Even numbers, so that the middle falls between two.
  // As large a picture as phones and tablets can hold, and as large as computers draw to quickly:
  // Chrome on a Mac nearly stops somewhere between 33 and 42 million.
  // An iPad says that it is a Mac, but no Mac has a touch screen.
  const handheld = matchMedia('(pointer: coarse)').matches || /^Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1;
  const MOST = handheld ? 16.7e6 : 34e6;
  const dots = times => {
    const k = devicePixelRatio * times;
    return { k, wide: Math.ceil(Math.round(stage.clientWidth * k) / 2) * 2, high: Math.ceil(Math.round(stage.clientHeight * k) / 2) * 2 };
  };
  const label = () => {
    for (const option of choice.options) {
      const { wide, high } = dots(option.value), count = wide * high;
      const text = `${option.dataset.name}: ${count.toLocaleString('en-GB', { notation: 'compact', compactDisplay: 'long', maximumSignificantDigits: 2 })}`;
      if (option.text !== text) option.text = text;
      option.hidden = option.disabled = option.value > 1 && count > MOST;
      if (option.disabled && option.selected) choice.value = 1;
    }
  };
  const fit = () => {
    if (!stage.clientWidth || !stage.clientHeight) return;
    label();
    const { k, wide, high } = dots(choice.value);
    // Each dot exactly over its pixels, even where rounding up made the picture a little too large.
    canvas.style.width = `${wide / k}px`;
    canvas.style.height = `${high / k}px`;
    if (wide === canvas.width && high === canvas.height) return;
    keep();
    canvas.width = wide;
    canvas.height = high;
    show(view, true);
  };
  // Moving to another screen can change its pixels without changing the size of the window.
  const watch = () => matchMedia(`(resolution: ${devicePixelRatio}dppx)`).addEventListener('change', () => { fit(); watch(); }, { once: true });
  watch();
  choice.addEventListener('change', fit);

  // The place in the address, if there is one.
  const read = () => {
    const [x, y, zoom] = location.hash.slice(1).split(',');
    const to = { x: parsed(x), y: parsed(y ?? ''), zoom: clamp(+zoom, 1, DEEPEST) };
    return to.x !== null && to.y !== null && to.zoom > 0 ? to : start;
  };
  addEventListener('hashchange', () => { run++; show(read(), true); });
  view = read();
  canvas.width = canvas.height = 0;
  new ResizeObserver(fit).observe(stage);
}
