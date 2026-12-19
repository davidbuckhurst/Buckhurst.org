// The controls beside a photo that show and hide the names of things in it:
// one for each, and one for all of them.
const [all, ...each] = document.querySelectorAll('.details input');
const names = document.querySelectorAll('.name');
const update = () => {
  each.forEach((box, i) => names[i].classList.toggle('shown', box.checked));
  const on = each.filter(box => box.checked).length;
  all.checked = on === each.length;
  all.indeterminate = on > 0 && on < each.length;
};
all.addEventListener('change', () => {
  for (const box of each) box.checked = all.checked;
  update();
});
each.forEach((box, i) => box.addEventListener('change', () => {
  update();
  // The photo is taller than the window. Where the controls stay beside it, go
  // to the thing just named if it is out of sight.
  if (!box.checked || getComputedStyle(box.closest('.details')).position !== 'sticky') return;
  const ring = names[i].querySelector('i'), { top, bottom } = ring.getBoundingClientRect();
  if (top > 60 && bottom < innerHeight - 90) return;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  ring.scrollIntoView({ block: 'center', inline: 'nearest', behavior: still ? 'auto' : 'smooth' });
}));
update();
