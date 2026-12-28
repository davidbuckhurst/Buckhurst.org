// The Books page opens on every book, then shows one theme at a time. The one on
// show is in the address, as in /books/#horror, so that it can be linked to and the
// Back button works.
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
    document.querySelector('.chosen')?.classList.remove('chosen');
    return shelves[links.indexOf(chosen)];
  };
  document.querySelector('.shelves').addEventListener('click', e => {
    const link = e.target.closest('a');
    if (!link || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    // Change the address without the jump down the page that a link would make,
    // leaving a note of how far down this one was, for the Back button.
    e.preventDefault();
    if (link.hash !== location.hash) {
      history.replaceState({ y: scrollY }, '');
      history.pushState(null, '', link.hash);
    }
    const shelf = show();
    // Say the new theme to a screen reader, and carry on from its books.
    shelf.querySelector('h2').focus({ preventScroll: true });
    // A cover among all the books opens its theme at that book.
    const book = link.dataset.book && shelf.querySelector(`li[data-book="${link.dataset.book}"]`);
    if (!book) return;
    book.classList.add('chosen');
    book.scrollIntoView({ block: 'center' });
  });
  addEventListener('popstate', e => {
    show();
    if (e.state) scrollTo(0, e.state.y);
  });
  show();
}
