// The World Map. The whole world shows a circle for each region; opening one
// zooms in to its places, and each place has a card. The address keeps track
// (#japan, #kyoto), so the Back button and links work.
{
  const atlas = document.querySelector('.atlas'), globe = atlas.querySelector('.globe');
  const svg = globe.querySelector('svg'), out = atlas.querySelector('.out'), coasters = atlas.querySelector('.coasters');
  const pins = [...globe.querySelectorAll('.pin')], cards = [...atlas.querySelectorAll('.card')];
  const still = matchMedia('(prefers-reduced-motion: reduce)');

  // The map is Mercator's, 3600 units wide from 170 degrees west, cut off at 76.5
  // degrees north (see _includes/world-map.svg).
  const W = 3600, H = 1920;
  const north = lat => Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)) * 1800 / Math.PI;
  for (const p of pins) {
    p.at = p.dataset.lat
      ? [(+p.dataset.lon + 170) * 10, north(76.5) - north(+p.dataset.lat)]
      : [parseFloat(p.style.left) / 100 * W, parseFloat(p.style.top) / 100 * H];
    p.style.left = p.style.top = '';
    if (p.dataset.id) p.setAttribute('role', 'button');
  }
  atlas.classList.add('ready');

  const find = id => pins.find(p => p.dataset.id === id);
  const placesIn = id => pins.filter(p => p.dataset.in === id);

  // What is in view: the middle, and how many units wide.
  let view, region = null, place = null;
  const size = () => [globe.clientWidth, globe.clientHeight];
  const show = () => {
    const [w, h] = size(), k = w / view[2];
    svg.setAttribute('viewBox', [view[0] - view[2] / 2, view[1] - h / k / 2, view[2], h / k].join(' '));
    const seen = pins.filter(p => !p.hidden);
    for (const p of seen) {
      p.xy = [w / 2 + (p.at[0] - view[0]) * k, h / 2 + (p.at[1] - view[1]) * k];
      p.r = parseFloat(getComputedStyle(p).getPropertyValue('--r'));
    }
    // Nudge circles apart where they would overlap. Dots make way for badges, and both for red circles.
    for (let round = 0, hit = true; hit && round < 40; round++) {
      hit = false;
      seen.forEach((a, i) => seen.slice(i + 1).forEach(b => {
        const dx = b.xy[0] - a.xy[0], dy = b.xy[1] - a.xy[1], gap = Math.hypot(dx, dy);
        const push = a.r + b.r + 2 - gap;
        if (push < 0.1 || !gap) return;
        hit = true;
        const rank = p => p.dataset.id ? 2 : p.matches('.park') ? 1 : 0;
        const share = rank(a) === rank(b) ? 0.5 : rank(a) < rank(b) ? 1 : 0;
        a.xy = [a.xy[0] - dx / gap * push * share, a.xy[1] - dy / gap * push * share];
        b.xy = [b.xy[0] + dx / gap * push * (1 - share), b.xy[1] + dy / gap * push * (1 - share)];
      }));
    }
    for (const p of seen) p.style.visibility = p.xy[0] < 0 || p.xy[1] < 0 || p.xy[0] > w || p.xy[1] > h ? 'hidden' : '';
    for (const p of seen) p.style.transform = `translate(${p.xy[0]}px,${p.xy[1]}px)`;
  };
  // The view that fits a region's places, beside the card where that lies over the map.
  const fit = id => {
    const [w, h] = size();
    // On a short, wide screen the whole world loses some of the Arctic.
    if (!id) return [W / 2, Math.max(H / 2, H - h / w * W / 2), W];
    const at = placesIn(id).map(p => p.at), xs = at.map(a => a[0]), ys = at.map(a => a[1]);
    const left = getComputedStyle(atlas.querySelector('.cards')).position === 'absolute' ? 330 : 0;
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const k = Math.min((w - left - (left ? 130 : 110)) / (x1 - x0), (h - 110) / (y1 - y0));
    return [(x0 + x1) / 2 - left / 2 / k, (y0 + y1) / 2, w / k];
  };

  // The circle nearest a point on the page, if it is close enough.
  const nearest = (e, reach) => {
    const b = globe.getBoundingClientRect(), far = p => Math.hypot(p.xy[0] + b.left - e.clientX, p.xy[1] + b.top - e.clientY) - p.r;
    return pins.filter(p => !p.hidden && !p.style.visibility && far(p) < reach).sort((a, c) => far(a) - far(c))[0];
  };
  // Names only show for the circle being pointed at.
  let named = null;
  const name = pin => {
    if (pin === named) return;
    if (named) named.classList.remove('named');
    if (pin) pin.classList.add('named');
    named = pin;
    globe.style.cursor = pin && pin.dataset.id ? 'pointer' : '';
  };
  globe.addEventListener('pointermove', e => {
    if (e.pointerType === 'mouse') name(e.target.closest('button') || atlas.matches('.moving') ? null : nearest(e, 10) || null);
  });
  globe.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') name(null); });

  let run = 0;
  const move = to => {
    const id = ++run, from = view;
    name(null);
    atlas.classList.toggle('close', !!region);
    const arrive = () => {
      if (id !== run) return;
      run++;
      view = to;
      show();
      atlas.classList.remove('moving');
    };
    if (!from || still.matches) return arrive();
    atlas.classList.add('moving');
    let start;
    const tick = now => {
      if (id !== run) return;
      start ??= now;
      const p = (now - start) / 900;
      if (p >= 1) return arrive();
      const e = p * p * (3 - 2 * p), wide = from[2] * (to[2] / from[2]) ** e;
      // Keep the place being zoomed into steady, rather than sliding past it.
      const t = Math.abs(to[2] - from[2]) < 1 ? e : (wide - from[2]) / (to[2] - from[2]);
      view = [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t, wide];
      show();
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    setTimeout(arrive, 1100);   // in case the browser pauses animation
  };

  // Show what the address asks for.
  const read = () => {
    const pin = find(location.hash.slice(1)), was = region;
    place = pin && pin.dataset.in ? pin : null;
    region = pin ? pin.dataset.in || pin.dataset.id : null;
    for (const p of pins) {
      if (!p.dataset.id) continue;
      p.hidden = region ? p.dataset.in !== region : !!p.dataset.in && !('alone' in p.dataset);
      if ('alone' in p.dataset) p.classList.toggle('region', !region);
      if (p === place) p.setAttribute('aria-current', 'true');
      else p.removeAttribute('aria-current');
    }
    for (const c of cards) c.hidden = !pin || c.dataset.card !== pin.dataset.id;
    out.hidden = !region;
    if (!view || was !== region) move(fit(region));
  };
  const go = (id, replace) => {
    history[replace ? 'replaceState' : 'pushState'](null, '', id ? '#' + id : location.pathname);
    read();
    atlas.scrollIntoView({ block: 'nearest', behavior: still.matches ? 'auto' : 'smooth' });
  };

  globe.addEventListener('click', e => {
    if (e.target === out) {
      go('');
      return document.activeElement.blur();
    }
    if (e.target.closest('.coasters')) {
      // The parks take the place of the brown dots, so that neither crowds the other.
      const on = coasters.getAttribute('aria-pressed') !== 'true';
      coasters.setAttribute('aria-pressed', on);
      for (const p of pins) if (!p.dataset.id) p.hidden = p.matches('.park') !== on;
      name(null);
      return show();
    }
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (e.target.closest('a')) e.preventDefault();
    // A click from the keyboard has no position. Fingers need more room than a mouse.
    const pin = e.detail ? nearest(e, e.pointerType === 'mouse' ? 10 : 20) : e.target.closest('.pin');
    name(pin && !pin.dataset.id ? pin : null);
    if (pin && !pin.dataset.id) return;
    if (pin) go(pin.dataset.id, !!region);
  });
  // These act as buttons, so the space bar should work too.
  globe.addEventListener('keydown', e => {
    if (e.key === ' ' && e.target.closest('.pin')) { e.preventDefault(); e.target.click(); }
  });
  addEventListener('keydown', e => { if (e.key === 'Escape' && region) go(''); });
  addEventListener('popstate', read);
  read();
  let was = size().join();
  new ResizeObserver(() => {
    if (size().join() === was) return;
    was = size().join();
    run++;
    atlas.classList.remove('moving');
    view = fit(region);
    show();
  }).observe(globe);
}
