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

// The one thing that moves on this page: scrolling takes the shelf from morning to night. The pictures are the same shelf at seven hours,
// each laid over the one before, and the tag walks to the bottle that suits the hour.
const scene = $('.scene');
if (scene && window.gsap) {
  gsap.registerPlugin(ScrollTrigger);
  // gsap calls this again when the screen is turned, and undoes it when someone asks for less motion.
  gsap.matchMedia().add({ tall: '(max-aspect-ratio: 4/5)', wide: '(min-aspect-ratio: 4/5)', still: '(prefers-reduced-motion: reduce)' }, ({ conditions: { tall, still } }) => {
    const stage = $('.stage'), tag = $('.tag'), time = tag.querySelector('b'), text = tag.querySelector('span');
    const hours = $$('.hours li').map((li) => ({ time: li.querySelector('b').textContent, text: li.querySelector('span').textContent, x: +(tall ? li.dataset.tallX : li.dataset.x), row: +li.dataset.row }));
    let now = -1;
    const show = (i, jump) => {
      if (i === now) return;
      now = i;
      const h = hours[i];
      time.textContent = h.time;
      text.textContent = h.text;
      // under its bottle, but never off the screen
      const half = tag.offsetWidth / 2, edge = (stage.offsetWidth - page.clientWidth) / 2 + 16;
      const x = gsap.utils.clamp(edge, stage.offsetWidth - edge - 2 * half, (h.x / 100) * stage.offsetWidth - half);
      const y = tall && h.row === 1 ? -0.322 * stage.offsetHeight : 0;
      gsap.to(tag, { x, y, duration: jump ? 0 : 0.45, ease: 'power3.out', overwrite: true });
    };
    gsap.set(tag, { top: tall ? '90.6%' : '83.4%' });
    show(0, true);
    const place = () => { const i = now; now = -1; show(i, true); };
    addEventListener('resize', place);
    document.fonts.ready.then(place);
    if (still) return () => removeEventListener('resize', place);

    const lights = [1, 2, 3, 4, 5, 6].map((i) => { const img = new Image(); img.className = 'light'; img.alt = ''; img.src = `img/shelf/${tall ? 'tall' : 'wide'}-${i}.webp`; return img; });
    $('.paint').before(...lights);
    const day = gsap.timeline({ defaults: { ease: 'none', duration: 1 }, scrollTrigger: {
      trigger: scene, start: () => (scene.offsetHeight > innerHeight ? 'bottom bottom' : 'top top'), end: () => `+=${innerHeight * 2.4}`, pin: true, scrub: 0.4, anticipatePin: 1, invalidateOnRefresh: true,
      onUpdate: (s) => show(Math.min(5, Math.floor(s.progress * 6))),
    } });
    lights.forEach((img, i) => day.fromTo(img, { opacity: 0 }, { opacity: 1 }, i));
    // at night there is less of the paint to see
    day.to('.paint', { opacity: 0.4 }, 5);
    // white words once the wall is dark
    day.fromTo(scene, { '--dusk': 0 }, { '--dusk': 1, duration: 0.6 }, 5);
    day.to('.hero .intro', { color: '#fff', duration: 0.3 }, 5.35);
    return () => { removeEventListener('resize', place); lights.forEach((i) => i.remove()); };
  });
}
