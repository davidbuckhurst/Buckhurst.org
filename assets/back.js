// The menu on inner pages grows out into the diagram. This leaves a note of
// where the menu's circles are, and a copy of the page to fade, for map.js.
document.querySelector('.chain').addEventListener('click', e => {
  const link = e.target.closest('a');
  if (!link || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  const links = [...document.querySelectorAll('.chain a')], home = links[0].href;
  const dots = {};
  for (const a of links) {
    const box = a.getBoundingClientRect(), dot = getComputedStyle(a, '::before');
    const r = parseFloat(dot.width) / 2;
    dots[a.dataset.id || 'home'] = [box.left + box.width / 2, box.top + parseFloat(dot.top) + r, r];
  }
  // A page with nothing inside it, such as About, opens the whole diagram when
  // it is already the one on show.
  const id = link.getAttribute('aria-current') === 'page' && link.dataset.leaf ? '' : link.dataset.id;
  // A page with its own look, such as Japan, can't be copied with this site's
  // styles, so leave its two blocks of colour.
  const ours = document.querySelector('link[href$="/assets/site.css"]'), top = document.querySelector('header');
  const block = (el, height) => `<div style="height:${height};background:${getComputedStyle(el).backgroundColor}"></div>`;
  const html = ours ? top.outerHTML + document.querySelector('main').outerHTML
    : `<div>${block(top, top.offsetHeight + 'px')}${block(document.body, '300vh')}</div>`;
  try {
    sessionStorage.setItem('from', JSON.stringify({
      dots,
      look: document.body.className,
      html,
      scroll: scrollY,
    }));
  } catch { /* no storage: the diagram simply opens */ }
  location.href = id ? home + '#' + id : home;
});
