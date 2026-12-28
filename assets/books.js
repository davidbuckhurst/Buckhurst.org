// The Books page shows one theme at a time. The one on show is in the address,
// as in /books/#horror, so that it can be linked to and the Back button works.
{
  const links = [...document.querySelectorAll('.themes a')];
  // The addresses are only for finding a theme here: with no such place left on the
  // page, a link to one opens at the top, with the themes in view.
  const shelves = links.map(a => document.getElementById(a.hash.slice(1)));
  for (const shelf of shelves) shelf.removeAttribute('id');
  const show = () => {
    const chosen = links.find(a => a.hash === location.hash) || links[0];
    links.forEach((a, i) => {
      const on = a === chosen;
      if (on) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
      shelves[i].hidden = !on;
    });
  };
  document.querySelector('.themes').addEventListener('click', e => {
    const link = e.target.closest('a');
    if (!link || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    // Change the address without the jump down the page that a link would make.
    e.preventDefault();
    if (link.hash !== location.hash) history.pushState(null, '', link.hash);
    show();
    // Say the new theme to a screen reader, and carry on from its books.
    shelves.find(s => !s.hidden).querySelector('h2').focus({ preventScroll: true });
  });
  addEventListener('popstate', show);
  show();
}
