// Clicking a photo opens its larger copy over the page. Without this script the
// links still work: they go straight to the larger picture.
(() => {
  const links = [...document.querySelectorAll('.photos a')];
  if (!links.length || !window.HTMLDialogElement) return;
  const box = document.createElement('dialog');
  box.className = 'large';
  box.setAttribute('aria-label', 'Photo');
  box.innerHTML = '<img alt=""><button class="back" aria-label="Previous photo">\u2039</button><button class="on" aria-label="Next photo">\u203a</button><button class="shut" aria-label="Close">\u00d7</button>';
  document.body.append(box);
  const img = box.querySelector('img');
  let at = 0;

  function show(i) {
    at = (i + links.length) % links.length;
    const small = links[at].querySelector('img');
    img.alt = small.alt;
    img.src = small.currentSrc || small.src; // already here, so it shows at once
    const big = new Image(), mine = at;
    big.onload = () => { if (box.open && at === mine) img.src = big.src; };
    big.src = links[at].href;
  }
  links.forEach((a, i) => a.addEventListener('click', e => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    box.showModal();
    document.documentElement.style.overflow = 'hidden';
    show(i);
  }));
  box.addEventListener('close', () => {
    document.documentElement.style.overflow = '';
    links[at].focus({ preventScroll: true });
    links[at].scrollIntoView({ block: 'nearest' });
  });
  box.addEventListener('click', e => {
    const c = e.target.className;
    if (c === 'back') show(at - 1); else if (c === 'on') show(at + 1); else box.close();
  });
  box.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft') show(at - 1);
    if (e.key === 'ArrowRight') show(at + 1);
  });
  if (links.length < 2) box.querySelectorAll('.back,.on').forEach(b => b.remove());
})();
