const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
const page = document.documentElement;

// menu on small screens
const menu = $('#menu');
$('.menu-btn').onclick = () => menu.showModal();
menu.onclick = (e) => { if (e.target.closest('a, button')) menu.close(); };

// the header turns solid once the page has moved
const bar = $('.bar'), float = () => bar.classList.toggle('float', scrollY > 40);
addEventListener('scroll', float, { passive: true });
float();

// the page wears the season, like the app; picking another one changes the colors and the phones
const tint = () => { $('meta[name=theme-color]').content = getComputedStyle(page).getPropertyValue('--field').trim(); };
const seasons = $$('[data-to]'), shots = $$('[data-shot]');
const mark = () => seasons.forEach((b) => b.setAttribute('aria-pressed', b.dataset.to === page.dataset.season));
seasons.forEach((b) => {
  const src = (i) => `img/${i.dataset.shot}-${b.dataset.to}.webp`;
  // ready before the click
  b.onpointerenter = b.onfocus = () => shots.forEach((i) => { new Image().src = src(i); });
  b.onclick = () => { page.dataset.season = b.dataset.to; shots.forEach((i) => { i.src = src(i); }); mark(); tint(); };
});
mark();
tint();
