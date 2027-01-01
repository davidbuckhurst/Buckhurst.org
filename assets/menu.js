// Pages that the main menu links to fade into each other, with the menu's circles
// moving to their new places (see menu.css), also with the Back button. Any other
// link opens as usual.
addEventListener('pageswap', e => {
  const page = url => url?.split('#')[0], to = page(e.activation?.entry.url);
  if (![...document.querySelectorAll('[aria-label=Main] a')].some(a => page(a.href) === to)) e.viewTransition?.skipTransition();
});
