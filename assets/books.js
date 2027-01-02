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
    if (!link || link.dataset.about || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    // Change the address without the jump down the page that a link would make,
    // leaving a note of how far down this one was, for the Back button.
    e.preventDefault();
    go(link.hash, link.dataset.book);
  });
  const go = (hash, cover) => {
    if (hash !== location.hash) {
      history.replaceState({ y: scrollY }, '');
      history.pushState(null, '', hash);
    }
    const shelf = show();
    // Say the new theme to a screen reader, and carry on from its books.
    shelf.querySelector('h2').focus({ preventScroll: true });
    // A cover among all the books opens its theme at that book.
    const book = cover && shelf.querySelector(`li[data-book="${cover}"]`);
    if (!book) return;
    book.classList.add('chosen');
    book.scrollIntoView({ block: 'center' });
  };

  // Most books open a panel over the page, with a quote and what Wikipedia says about
  // them. The words come in one file, asked for when they are likely to be wanted.
  const about = document.querySelector('.about'), part = s => about.querySelector(s);
  let words, cover;
  const ask = () => words ||= fetch(about.dataset.src).then(r => r.ok ? r.json() : Promise.reject()).catch(() => { words = null; });
  books.addEventListener('pointerover', ask, { once: true });
  books.addEventListener('click', async e => {
    const chosen = e.target.closest('[data-about]');
    if (!chosen || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    const name = cover = chosen.dataset.about, book = (await ask())?.[name];
    if (name !== cover || about.open) return;
    // With no words to show, a cover still leads to its theme.
    if (!book) return chosen.hash && go(chosen.hash, name);
    const { quote, summary, article } = book.about;
    part('img').src = about.dataset.covers + name;
    part('h2').textContent = book.title;
    part('.by').textContent = book.year ? `${book.author}, ${book.year}` : book.author;
    // A / in a quote marks a new line of verse or a new speaker.
    part('blockquote').textContent = quote ? `“${quote.replaceAll(' / ', '\n')}”` : '';
    part('blockquote').hidden = !quote;
    part('.summary').hidden = !summary;
    part('.text').textContent = summary || '';
    part('.article').textContent = article ? decodeURIComponent(article).replaceAll('_', ' ') : '';
    part('.article').href = 'https://en.wikipedia.org/wiki/' + encodeURIComponent(article);
    const more = part('.more');
    more.hidden = !book.id || location.hash === '#' + book.id;
    more.hash = book.id || 'all';
    more.textContent = `See it in ${book.theme}`;
    about.showModal();
    about.scrollTop = 0;
  });
  about.addEventListener('click', e => {
    if (e.target === about || e.target.closest('.shut')) return about.close();
    const more = e.target.closest('.more');
    if (!more || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    about.close();
    go(more.hash, cover);
  });
  addEventListener('popstate', e => {
    show();
    if (e.state) scrollTo(0, e.state.y);
  });
  show();
}
