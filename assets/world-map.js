// The World Map, and the Coasters map, whose parks each have a card of rides. The whole world shows a circle for each region; opening one
// zooms in to its places, and each place has a card. The address keeps track
// (#japan, #kyoto), so the Back button and links work.
{
  const atlas = document.querySelector('.atlas'), globe = atlas.querySelector('.globe');
  const svg = globe.querySelector('svg'), out = atlas.querySelector('.out');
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
  // Whether the place cards lie over the map (on wider screens). The Coasters map has none.
  const cardsBeside = () => { const c = atlas.querySelector('.cards'); return !!c && getComputedStyle(c).position === 'absolute'; };
  const placesIn = id => pins.filter(p => p.dataset.in === id);

  // Dots that sit close together, four or more, make an area to zoom in to.
  const areas = ['.been', '.park'].flatMap(kind => {
    const left = pins.filter(p => p.matches(kind)), found = [];
    while (left.length) {
      const area = [left.shift()];
      for (const a of area) {
        for (const b of left.filter(b => Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1]) < 125)) area.push(...left.splice(left.indexOf(b), 1));
      }
      if (area.length > 3) found.push(area);
    }
    return found;
  });
  // Its address is "around-" and the name of its first dot.
  const address = area => 'around-' + area[0].textContent.trim().toLowerCase().replace(/[^a-z]+/g, '-');

  // What is in view: the middle, and how many units wide.
  let view, area = null, region = null, place = null, park = null;
  const size = () => [globe.clientWidth, globe.clientHeight];
  const show = () => {
    const [w, h] = size(), k = w / view[2];
    svg.setAttribute('viewBox', [view[0] - view[2] / 2, view[1] - h / k / 2, view[2], h / k].join(' '));
    // Keep the lettering on the map from growing as it zooms in.
    svg.style.setProperty('--lettering', Math.min(1, 1.3 * view[2] / W));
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
  const fit = () => {
    const [w, h] = size();
    // On a short, wide screen the whole world loses some of the Arctic.
    if (!region && !area && !park) return [W / 2, Math.max(H / 2, H - h / w * W / 2), W];
    const at = (area || (park ? [park] : placesIn(region))).map(p => p.at), xs = at.map(a => a[0]), ys = at.map(a => a[1]);
    const left = cardsBeside() ? 330 : 0;
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    // An area, or a park, has room for the button, and for the park's card where that lies over the map.
    if (area || park) {
      const side = park && cardsBeside() ? 330 : 0;
      // A park on its own shows the country round it.
      const k = Math.min((w - side - 110) / (x1 - x0), (h - 120) / (y1 - y0), w / (area ? 450 : 1100));
      return [(x0 + x1) / 2 - side / 2 / k, (y0 + y1) / 2 + 18 / k, w / k];
    }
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
  };
  // A dotted line goes round the area being pointed at.
  const around = globe.querySelector('.around');
  const circle = area => {
    const on = area.map(p => p.xy), mid = [0, 1].map(i => on.reduce((sum, q) => sum + q[i], 0) / on.length);
    let far;
    for (let i = 1; i < 300; i++) {
      far = on.reduce((a, b) => Math.hypot(a[0] - mid[0], a[1] - mid[1]) > Math.hypot(b[0] - mid[0], b[1] - mid[1]) ? a : b);
      mid[0] += (far[0] - mid[0]) / (i + 1);
      mid[1] += (far[1] - mid[1]) / (i + 1);
    }
    return [...mid, Math.max(...on.map(q => Math.hypot(q[0] - mid[0], q[1] - mid[1]))) + area[0].r + 10];
  };
  const areaAt = e => {
    if (region || area || park) return null;
    const b = globe.getBoundingClientRect();
    return areas.find(a => {
      if (a[0].hidden) return false;
      const [x, y, r] = circle(a);
      return Math.hypot(x + b.left - e.clientX, y + b.top - e.clientY) < r;
    }) || null;
  };
  let outlined = null;
  const outline = a => {
    if (a === outlined) return;
    outlined = a;
    around.hidden = !a;
    if (!a) return;
    const [x, y, r] = circle(a);
    around.style.cssText = `left:${x - r}px;top:${y - r}px;width:${2 * r}px;height:${2 * r}px`;
  };
  globe.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    const off = e.target.closest('button') || atlas.matches('.moving'), pin = off ? null : nearest(e, 10) || null;
    name(pin);
    outline(off ? null : areaAt(e));
    globe.style.cursor = pin && pin.dataset.id ? 'pointer' : outlined ? 'zoom-in' : '';
  });
  globe.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') { name(null); outline(null); } });

  // Put the way back out beside the places in view: to their right if it fits, or
  // in the nearest clear spot to that.
  const beside = () => {
    if (!region && !area && !park) return;
    const [w, h] = size(), bw = out.offsetWidth, bh = out.offsetHeight, gap = 16;
    const on = (area || (park ? [park] : placesIn(region))).map(p => p.xy), xs = on.map(q => q[0]), ys = on.map(q => q[1]);
    const ideal = [Math.max(...xs) + 32, (Math.min(...ys) + Math.max(...ys) - bh) / 2];
    const clear = pins.filter(p => !p.hidden && !p.style.visibility).map(p => [p.xy[0] - p.r, p.xy[1] - p.r, p.xy[0] + p.r, p.xy[1] + p.r]);
    const key = atlas.querySelector('.key');
    if (key) clear.push([key.offsetLeft, key.offsetTop, key.offsetLeft + key.offsetWidth, key.offsetTop + key.offsetHeight]);
    if ((region || park) && cardsBeside()) clear.push([0, 0, 316, h]);
    let best = [w - bw - gap, h - bh - gap], least = Infinity;
    const spots = [ideal];
    for (let x = gap; x <= w - bw - gap; x += 6) for (let y = gap; y <= h - bh - gap; y += 6) spots.push([x, y]);
    for (const [x, y] of spots) {
      const far = Math.hypot(x - ideal[0], y - ideal[1]);
      if (far >= least || x < gap || y < gap || x + bw > w - gap || y + bh > h - gap) continue;
      if (clear.some(c => x < c[2] + 10 && x + bw > c[0] - 10 && y < c[3] + 10 && y + bh > c[1] - 10)) continue;
      best = [x, y];
      least = far;
    }
    out.style.cssText = `left:${best[0]}px;top:${best[1]}px`;
  };

  let run = 0;
  const move = to => {
    const id = ++run, from = view;
    name(null);
    outline(null);
    atlas.classList.toggle('close', !!region);
    atlas.classList.toggle('area', !!area);
    const arrive = () => {
      if (id !== run) return;
      run++;
      view = to;
      show();
      atlas.classList.remove('moving');
      beside();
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
    const to = location.hash.slice(1), pin = to && find(to), was = region, old = area, oldPark = park;
    park = pin && 'park' in pin.dataset ? pin : null;
    // A park opened from inside an area keeps the area in view.
    area = areas.find(a => address(a) === to) || (park && old && old.includes(park) ? old : null);
    place = pin && (pin.dataset.in || park) ? pin : null;
    region = pin && !park ? pin.dataset.in || pin.dataset.id : null;
    for (const p of pins) {
      if (!p.dataset.id) continue;
      p.hidden = region ? p.dataset.in !== region : !!p.dataset.in && !('alone' in p.dataset);
      if ('alone' in p.dataset) p.classList.toggle('region', !region);
      if (p === place) p.setAttribute('aria-current', 'true');
      else p.removeAttribute('aria-current');
    }
    for (const c of cards) c.hidden = !pin || c.dataset.card !== pin.dataset.id;
    out.hidden = !region && !area && !park;
    if (!view || was !== region || old !== area || oldPark !== park) move(fit());
  };
  const go = (id, replace) => {
    history[replace ? 'replaceState' : 'pushState'](null, '', id ? '#' + id : location.pathname);
    read();
    atlas.scrollIntoView({ block: 'nearest', behavior: still.matches ? 'auto' : 'smooth' });
  };

  globe.addEventListener('click', e => {
    if (e.target.closest('.out')) {
      go('');
      return document.activeElement.blur();
    }
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (e.target.closest('a')) e.preventDefault();
    // A click from the keyboard has no position. Fingers need more room than a mouse.
    const pin = e.detail ? nearest(e, e.pointerType === 'mouse' ? 10 : 20) : e.target.closest('.pin');
    if (pin && pin.dataset.id && !('park' in pin.dataset)) return go(pin.dataset.id, !!region);
    // A park in a crowded area zooms in to the area first.
    const into = region || area || park ? null : areas.find(a => a.includes(pin)) || (e.detail ? areaAt(e) : null);
    if (into) go(address(into));
    else if (pin && pin.dataset.id) go(pin.dataset.id, !!park);
    else name(pin || null);
  });
  // These act as buttons, so the space bar should work too.
  globe.addEventListener('keydown', e => {
    if ((e.key === ' ' || e.key === 'Enter' && e.target.tagName !== 'A') && e.target.closest('.pin')) { e.preventDefault(); e.target.click(); }
  });
  addEventListener('keydown', e => { if (e.key === 'Escape' && (region || area || park)) go(''); });
  addEventListener('popstate', read);
  read();
  let was = size().join();
  new ResizeObserver(() => {
    if (size().join() === was) return;
    was = size().join();
    run++;
    atlas.classList.remove('moving');
    outline(null);
    view = fit();
    show();
    beside();
  }).observe(globe);
}
