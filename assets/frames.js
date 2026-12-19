// A set of photographs taken one after another, laid out in a grid in a single
// picture, and shown here one at a time. Drag across it, or use the slider.
for (const box of document.querySelectorAll('.frames')) {
  const view = box.querySelector('.frame'), slider = box.querySelector('input'), says = box.querySelector('output');
  const last = +slider.max;
  const show = () => {
    const i = slider.value - 1, across = +box.dataset.across;
    view.style.setProperty('--col', i % across);
    view.style.setProperty('--row', Math.floor(i / across));
    says.textContent = `Frame ${i + 1} of ${last}`;
    slider.setAttribute('aria-valuetext', says.textContent);
  };
  slider.addEventListener('input', show);
  show();

  let from = null;
  view.addEventListener('pointerdown', e => {
    if (e.button) return;
    from = [e.clientX, +slider.value];
    view.setPointerCapture(e.pointerId);
  });
  view.addEventListener('pointermove', e => {
    if (!from) return;
    // The Moon comes in from the right, so pulling left moves it on.
    const moved = (from[0] - e.clientX) / view.clientWidth * last;
    slider.value = Math.round(from[1] + moved);
    show();
  });
  const stop = () => { from = null; };
  view.addEventListener('pointerup', stop);
  view.addEventListener('pointercancel', stop);
}
