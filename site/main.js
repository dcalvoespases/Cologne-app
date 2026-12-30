const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
const page = document.documentElement;

// menu on small screens
const menu = $('#menu');
$('.menu-btn').onclick = () => menu.showModal();
menu.onclick = (e) => { if (e.target.closest('a, button')) menu.close(); };

// The pictures are the app's own screens. Today and Tonight in the first one work like in the app,
// and a season shows the app in that season's color.
const shots = $$('[data-shot]'), parts = $$('.parts [data-part]'), seasons = $$('[data-to]');
const src = (i, season = page.dataset.season, part = page.dataset.part) => `img/${i.dataset.shot === 'home' ? `home-${part}` : i.dataset.shot}-${season}.webp`;
const alt = { day: 'The app on the cologne to wear today: its bottle on a white tile, its name, why it suits and a Wear it today button', night: 'The app on the cologne to wear tonight: its bottle on a white tile, its name, why it suits and a Wear it tonight button' };
const show = () => {
  shots.forEach((i) => { i.src = src(i); if (i.dataset.shot === 'home') i.alt = alt[page.dataset.part]; });
  parts.forEach((b) => b.setAttribute('aria-pressed', b.dataset.part === page.dataset.part));
  seasons.forEach((b) => b.setAttribute('aria-pressed', b.dataset.to === page.dataset.season));
  const other = $('[data-other]');
  if (other) other.textContent = $(`.parts [data-part]:not([data-part=${page.dataset.part}])`).textContent;
};
// ready before the click
const ahead = (season, part) => shots.forEach((i) => { new Image().src = src(i, season, part); });
parts.forEach((b) => {
  b.onpointerenter = b.onfocus = () => ahead(page.dataset.season, b.dataset.part);
  b.onclick = () => { page.dataset.part = b.dataset.part; show(); };
});
seasons.forEach((b) => {
  b.onpointerenter = b.onfocus = () => ahead(b.dataset.to, page.dataset.part);
  b.onclick = () => { page.dataset.season = b.dataset.to; show(); };
});
show();
