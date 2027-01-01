// The Books page opens on every book, then shows one theme at a time. The one on
// show is in the address, as in /books/#horror, so that it can be linked to and the
// Back button works.
{
  const books = document.querySelector('.reading'), previous = books.querySelector('.shelves');
  // "Previous" is the first link and stands for all the themes, which open from it.
  const [back, ...years] = books.querySelectorAll('.years a');
  const links = [...previous.querySelectorAll('.themes a'), ...years];
  // The addresses are only for finding a theme here: with no such place left on the
  // page, a link to one opens at the top, with the themes in view.
  const shelves = links.map(a => document.getElementById(a.hash.slice(1)));
  for (const shelf of shelves) shelf.removeAttribute('id');
  const show = () => {
    const chosen = links.find(a => a.hash === location.hash) || links[0];
    const mark = (a, on) => on ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current');
    links.forEach((a, i) => {
      mark(a, a === chosen);
      shelves[i].hidden = a !== chosen;
    });
    previous.hidden = years.includes(chosen);
    mark(back, !previous.hidden);
    document.querySelector('.chosen')?.classList.remove('chosen');
    return shelves[links.indexOf(chosen)];
  };
  books.addEventListener('click', e => {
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
