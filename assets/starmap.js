// The Starmap. The whole sky shows a ring for each photo. Opening one slides the sky
// until its ring is at the left, with its text below and the whole photo to the
// right. The address keeps track (#andromeda), so the Back button and links work.
{
  const chart = document.querySelector('.chart'), lens = chart.querySelector('.lens');
  const svg = lens.querySelector('svg'), wide = lens.querySelector('.wide');
  const finds = [...lens.querySelectorAll('.find')], cards = [...chart.querySelectorAll('[data-card]')];
  const still = matchMedia('(prefers-reduced-motion: reduce)');

  // The map is a Mercator one, a unit to a degree across, with 82 degrees of right
  // ascension in the middle and east to the left (see _includes/starmap.svg).
  const TOP = -128.9, BOTTOM = 38.6;
  // An upright screen shows a part of the sky, as tall as there is room for, to swipe
  // across. It goes all the way round. "home" is the middle of the part on show.
  const upright = matchMedia('(max-width:940px) and (orientation:portrait)');
  const round = x => ((x % 360) + 540) % 360 - 180;
  let home = 32;   // Orion to Andromeda
  // All of it, or as much as fits the shape of the space: the middle, and how tall.
  const all = () => [upright.matches ? home : 0, (TOP + BOTTOM) / 2, Math.min(BOTTOM - TOP, 360 * lens.clientHeight / lens.clientWidth)];
  for (const f of finds) {
    const up = f.dataset.dec * Math.PI / 180;
    f.at = [(622 - f.dataset.ra) % 360 - 180, -Math.log(Math.tan(Math.PI / 4 + up / 2)) * 180 / Math.PI];
  }
  chart.classList.add('ready');

  const names = [...svg.querySelectorAll('.figures g, .ecliptic')].map(g => {
    const text = g.querySelector('text');
    const lines = g.querySelector('path').getAttribute('d').replace('Z', '').split('M').slice(1).map(l => l.split('L').map(p => p.split(' ').map(Number)));
    return { g, text, lines, home: +text.getAttribute('x') };
  });

  let view, open = null;
  // Up close: 70 degrees from top to bottom, or 40 on an upright screen, with the ring towards the top left, or
  // the middle left on a small screen.
  const near = f => {
    const wide = lens.clientWidth, high = lens.clientHeight, tall = upright.matches ? 40 : 70, k = high / tall;
    const big = matchMedia('(min-width:941px)').matches, r = big ? 64 : 48, edge = Math.max(16, innerWidth * 0.05);
    const x = edge + r, y = big ? parseFloat(getComputedStyle(chart).getPropertyValue('--up')) + 32 + r : high / 2;
    return [f.at[0] + (wide / 2 - x) / k, f.at[1] + (high / 2 - y) / k, tall];
  };
  const show = () => {
    if (!lens.clientWidth || !view[2]) return;   // not on screen yet; the resize below brings it back
    const wide = lens.clientWidth, high = lens.clientHeight, k = high / view[2], across = wide / k;
    svg.setAttribute('viewBox', [view[0] - across / 2, view[1] - view[2] / 2, across, view[2]].join(' '));
    // One pixel in the map's units, for its lettering, and how large to draw the stars.
    svg.style.setProperty('--u', 1 / k);
    svg.style.setProperty('--s', (upright.matches ? 0.8 : Math.min(1.2, wide / 1300 + 0.25)) * (view[2] / 168) ** -0.18);
    for (const f of finds) {
      f.xy = [wide / 2 + round(f.at[0] - view[0]) * k, high / 2 + (f.at[1] - view[1]) * k];
      f.r = f.querySelector('i').offsetWidth / 2;
    }
    // Nudge rings apart where they would overlap.
    for (let round = 0, hit = true; hit && round < 40; round++) {
      hit = false;
      finds.forEach((a, i) => finds.slice(i + 1).forEach(b => {
        const dx = b.xy[0] - a.xy[0], dy = b.xy[1] - a.xy[1], gap = Math.hypot(dx, dy) || 1, push = (a.r + b.r + 3 - gap) / 2;
        if (push < 0.1) return;
        hit = true;
        a.xy = [a.xy[0] - dx / gap * push, a.xy[1] - dy / gap * push];
        b.xy = [b.xy[0] + dx / gap * push, b.xy[1] + dy / gap * push];
      }));
    }
    for (const f of finds) {
      // On the whole map, a ring near the side stays in full view.
      if (view[2] > 100 && !upright.matches) f.xy[0] = Math.max(f.r + 8, Math.min(wide - f.r - 8, f.xy[0]));
      f.style.transform = `translate(${f.xy[0]}px,${f.xy[1]}px)`;
      // Keep a name on the page while its ring is.
      const label = f.querySelector('span'), half = label.offsetWidth / 2, slack = Math.max(0, half - f.r);
      const over = Math.max(0, f.xy[0] + half + 4 - wide), under = Math.max(0, half + 4 - f.xy[0]);
      f.style.setProperty('--shift', Math.min(slack, under) - Math.min(slack, over) + 'px');
      label.style.visibility = f.xy[0] < -f.r || f.xy[0] > wide + f.r ? 'hidden' : '';
      f.style.visibility = (open || !upright.matches) && (f.xy[0] < -f.r || f.xy[0] > wide + f.r || f.xy[1] < -f.r || f.xy[1] > high + f.r) ? 'hidden' : '';
    }
  };

  let run = 0;
  const move = to => {
    const id = ++run, from = view && [to[0] + round(view[0] - to[0]), view[1], view[2]];   // the short way round
    const arrive = () => {
      if (id !== run) return;
      run++;
      view = to;
      show();
      chart.classList.remove('moving');
    };
    if (!from || still.matches) return arrive();
    chart.classList.add('moving');
    let start;
    const tick = now => {
      if (id !== run) return;
      start ??= now;
      const p = (now - start) / 1300;
      if (p >= 1) return arrive();
      const e = p * p * (3 - 2 * p), across = from[2] * (to[2] / from[2]) ** e;
      // Keep the place being zoomed into steady, rather than sliding past it.
      const t = Math.abs(to[2] - from[2]) < 1 ? e : (across - from[2]) / (to[2] - from[2]);
      view = [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t, across];
      show();
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    setTimeout(arrive, 1500);   // in case the browser pauses animation
  };

  // Show what the address asks for.
  const read = () => {
    const was = open;
    open = finds.find(f => f.dataset.id === location.hash.slice(1)) || null;
    for (const f of finds) {
      if (f === open) f.setAttribute('aria-current', 'true');
      else f.removeAttribute('aria-current');
    }
    for (const c of cards) c.hidden = !open || c.dataset.card !== open.dataset.id;
    wide.hidden = !open;
    const high = lens.clientHeight;
    chart.classList.toggle('close', !!open);
    if (view && lens.clientHeight !== high) {
      // The space for the sky has changed height: carry on from the same place and size.
      const tall = view[2] * lens.clientHeight / high;
      view = [view[0], view[1] + (tall - view[2]) / 2, tall];
    }
    // Going back out, the photo should be on show.
    if (open && Math.abs(round(open.at[0] - home)) * high / (BOTTOM - TOP) > lens.clientWidth / 2 - 20) home = open.at[0];
    if (!view || was !== open) move(open ? near(open) : all());
  };
  const go = id => {
    history.pushState(null, '', id ? '#' + id : location.pathname);
    read();
  };

  // The constellation whose lines are nearest the pointer, if any are close, gets its name.
  let named = null;
  const name = (n, at) => {
    if (n === named) return;
    if (named) named.g.classList.remove('named');
    if (n) {
      n.g.classList.add('named');
      // Keep the name on the page, for one that runs off the side.
      const across = view[2] * lens.clientWidth / lens.clientHeight, room = across / 2 - n.text.getComputedTextLength() / 2 - 8 * across / lens.clientWidth;
      const x = n.home + Math.round((at - n.home) / 360) * 360;
      n.text.setAttribute('x', Math.max(view[0] - room, Math.min(view[0] + room, x)));
    }
    named = n;
  };
  const point = (e, reach) => {
    if (e.target.closest('.find, .wide') || chart.matches('.moving')) return name(null);
    const box = lens.getBoundingClientRect(), k = box.height / view[2];
    const x = (e.clientX - box.left - box.width / 2) / k + view[0], y = (e.clientY - box.top) / k + view[1] - view[2] / 2;
    let best = null, least = reach / k;
    for (const n of names) for (const line of n.lines) for (let i = 1; i < line.length; i++) {
      const ay = line[i - 1][1], dx = line[i][0] - line[i - 1][0], dy = line[i][1] - ay;
      // Over whichever copy of the line is nearest.
      const ax = line[i - 1][0] + Math.round((x - line[i - 1][0]) / 360) * 360;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
      const far = Math.hypot(ax + dx * t - x, ay + dy * t - y);
      if (far < least) [best, least] = [n, far];
    }
    name(best, x);
  };
  lens.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') point(e, 14); });
  lens.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') name(null); });

  // Swiping across an upright screen. It carries on a little after letting go.
  let drag = null, dragged = false;
  const slide = x => { home = round(x); view = all(); show(); };
  lens.addEventListener('pointerdown', e => {
    dragged = false;
    if (!upright.matches || open || !e.isPrimary || e.button || chart.matches('.moving')) return;
    run++;
    drag = { id: e.pointerId, x: e.clientX, from: home, speed: 0, at: e.clientX, time: e.timeStamp };
  });
  lens.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!dragged) {
      if (Math.abs(e.clientX - drag.x) < 6) return;
      dragged = true;
      drag.x += Math.sign(e.clientX - drag.x) * 6;
      name(null);
      lens.setPointerCapture(e.pointerId);
    }
    const k = lens.clientHeight / view[2], gone = Math.max(1, e.timeStamp - drag.time);
    drag.speed += ((e.clientX - drag.at) / gone - drag.speed) * Math.min(1, gone / 40);
    drag.at = e.clientX;
    drag.time = e.timeStamp;
    slide(drag.from - (e.clientX - drag.x) / k);
  });
  const drop = e => {
    if (!drag || e.pointerId !== drag.id) return;
    let speed = Math.max(-1.4, Math.min(1.4, drag.speed)), last = performance.now();
    if (!dragged || still.matches || e.type !== 'pointerup' || e.timeStamp - drag.time > 80) speed = 0;
    drag = null;
    const id = ++run;
    const glide = now => {
      if (id !== run || open || !upright.matches || Math.abs(speed) < 0.02) return;
      const gone = Math.min(50, Math.max(0, now - last));
      last = now;
      slide(home - speed * gone * view[2] / lens.clientHeight);
      speed *= Math.exp(-gone / 325);
      requestAnimationFrame(glide);
    };
    requestAnimationFrame(glide);
  };
  lens.addEventListener('pointerup', drop);
  lens.addEventListener('pointercancel', drop);
  lens.addEventListener('dragstart', e => e.preventDefault());
  // Moving through the photos with a keyboard brings each into view.
  lens.addEventListener('focusin', e => {
    const find = e.target.closest('.find');
    if (!find || open || !upright.matches || !find.matches(':focus-visible')) return;
    if (find.xy[0] > find.r && find.xy[0] < lens.clientWidth - find.r) return;
    home = find.at[0];
    move(all());
  });

  lens.addEventListener('click', e => {
    if (dragged) return e.preventDefault();
    if (e.pointerType !== 'mouse' && e.detail) point(e, 24);
    if (e.target.closest('.wide')) {
      go('');
      return document.activeElement.blur();
    }
    const find = e.target.closest('.find');
    if (!find || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    // Once it is open, another click shows the whole photo.
    if (find === open) {
      const link = cards.find(c => !c.hidden).querySelector('a[data-full]');
      if (link) { e.preventDefault(); link.click(); }
      return;
    }
    e.preventDefault();
    go(find.dataset.id);
  });

  // The whole photo, over the page. A click or Escape puts it away.
  const whole = chart.querySelector('.whole'), picture = whole.querySelector('img');
  chart.querySelector('.notes').addEventListener('click', e => {
    const link = e.target.closest('a[data-full]');
    if (!link || !whole.showModal || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    picture.style.backgroundImage = open.querySelector('i').style.backgroundImage;   // the small copy, until the large one arrives
    picture.src = link.href;
    picture.alt = link.dataset.alt;
    [picture.width, picture.height] = link.dataset.size.split(' ');
    picture.style.setProperty('--shape', picture.getAttribute('width') / picture.getAttribute('height'));
    whole.showModal();
  });
  whole.addEventListener('click', () => whole.close());
  whole.addEventListener('close', () => picture.removeAttribute('src'));
  addEventListener('keydown', e => { if (e.key === 'Escape' && open && !whole.open) go(''); });
  addEventListener('popstate', read);
  read();
  let was = lens.clientWidth + ' ' + lens.clientHeight;
  new ResizeObserver(() => {
    const now = lens.clientWidth + ' ' + lens.clientHeight;
    if (now === was) return;
    was = now;
    if (!chart.matches('.moving')) view = open ? near(open) : all();
    show();
  }).observe(lens);
}
