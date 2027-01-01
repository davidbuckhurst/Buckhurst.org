// The Books page opens on every book, then shows one theme at a time. The one on
// show is in the address, as in /books/#horror, so that it can be linked to and the
// Back button works.
{
  const books = document.querySelector('.reading');
  // Each choice at the top has its own group of themes, and opens the first of them.
  // A group with no themes to choose between is a single list, which its choice opens.
  const choices = [...books.querySelectorAll('.bookmarks a')];
  const groups = [...books.querySelectorAll('.group')].map((group, i) => {
    const themes = [...group.querySelectorAll('.themes a')];
    return { group, choice: choices[i], links: themes.length ? themes : [choices[i]] };
  });
  // The addresses are only for finding a theme here: with no such place left on the
  // page, a link to one opens at the top, with the themes in view.
  const shelves = new Map(groups.flatMap(g => g.links).map(a => [a.hash, document.getElementById(a.hash.slice(1))]));
  for (const shelf of shelves.values()) shelf.removeAttribute('id');
  const mark = (a, on) => on ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current');
  const show = () => {
    const hash = shelves.has(location.hash) ? location.hash : choices[0].hash;
    for (const [id, shelf] of shelves) shelf.hidden = id !== hash;
    for (const { group, choice, links } of groups) {
      for (const a of links) mark(a, a.hash === hash);
      group.hidden = !links.some(a => a.hash === hash);
      mark(choice, !group.hidden);
    }
    document.querySelector('.chosen')?.classList.remove('chosen');
    return shelves.get(hash);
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
