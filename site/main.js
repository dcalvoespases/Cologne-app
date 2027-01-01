// The season's paint, and four screens of the app made small, with colognes that don't exist.
const root = document.documentElement, $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
const made = (tag, attrs = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) k.startsWith('on') ? el.addEventListener(k.slice(2), v) : el.setAttribute(k, v);
  el.append(...kids);
  return el;
};
const still = matchMedia('(prefers-reduced-motion: reduce)');

// Smells: name, colour, ink. Colognes: id, name, brand, smells, colour of its box and magazine, ink.
const SMELL = { sea: ['Sea air', '#2E86AB', '#fff'], lemon: ['Lemon', '#F4A71D', '#15181A'], spice: ['Cinnamon', '#B5451B', '#fff'], amber: ['Warm amber', '#E8A33D', '#15181A'], flowers: ['Flowers', '#C93B6A', '#fff'], powder: ['Soft powder', '#F0C9D6', '#15181A'], wood: ['Dry wood', '#C48B53', '#15181A'], earth: ['Earth', '#6B4A32', '#fff'] };
const COLOGNES = [
  ['brisa', 'Brisa de Papel', 'Casa Norte', ['sea', 'lemon'], '#1D5C8A', '#fff'],
  ['ambar', 'Ámbar Lento', 'Taller Sur', ['amber', 'spice'], '#9C4A1A', '#FFF3DC'],
  ['jardin', 'Jardín Quieto', 'Casa Norte', ['flowers', 'powder'], '#B33A63', '#fff'],
  ['monte', 'Monte Seco', 'Taller Sur', ['wood', 'earth'], '#4A5A35', '#FFF3DC'],
];
const picture = (id, kind, alt = '') => made('img', { src: `img/demo/${id}-${kind}.webp`, alt });
const smells = (keys) => keys.map((k) => { const [name, c, t] = SMELL[k]; return made('span', { style: `--c:${c};--t:${t}` }, name); });

// Colour of the season
const seasons = $$('.seasons button'), follow = $('.follow'), year = root.dataset.season;
const paint = (season, auto) => {
  root.dataset.season = season;
  for (const b of seasons) b.setAttribute('aria-pressed', b.dataset.to === season);
  follow.setAttribute('aria-pressed', auto);
  const deco = $('[data-deco]');
  if (deco) deco.src = `app/furniture/s-${season}.webp`;
};
for (const b of seasons) b.onclick = () => paint(b.dataset.to, false);
if (follow) { follow.onclick = () => paint(year, true); paint(year, true); }

// Today
const today = $('.today');
if (today) {
  const wear = $('.wear', today);
  const show = (part) => {
    const night = part === 'night', [id, name, brand, notes] = COLOGNES[night ? 1 : 0];
    today.dataset.part = part;
    $('.furn', today).src = `app/furniture/31-${night ? 'lit' : 'niche'}.webp`;
    Object.assign($('.pair', today), { src: `img/demo/${id}-pair.webp`, alt: `A bottle beside its box, ${name}` });
    $('[data-name]', today).textContent = name;
    $('[data-brand]', today).textContent = brand;
    $('[data-smells]', today).replaceChildren(...smells(notes));
    for (const b of $$('.tabs button', today)) b.setAttribute('aria-pressed', b.dataset.part === part);
    wear.setAttribute('aria-pressed', false);
    wear.textContent = night ? 'Wear it tonight' : 'Wear it today';
  };
  for (const b of $$('.tabs button', today)) b.onclick = () => show(b.dataset.part);
  wear.onclick = () => {
    const on = wear.getAttribute('aria-pressed') !== 'true', night = today.dataset.part === 'night';
    wear.setAttribute('aria-pressed', on);
    wear.textContent = on ? 'Wearing it. Undo' : night ? 'Wear it tonight' : 'Wear it today';
  };
  show(root.dataset.part);
}

// Browse
const pile = $('.pile');
if (pile) {
  const opened = $('.opened');
  const FAMILIES = [['Fresh', 'Lemon, sea air', '#E89A1C', '#15181A', [0]], ['Floral', 'Roses, violets', '#C93B6A', '#fff', [2]], ['Fruity', 'Apple, berries', '#9C2340', '#fff', [2, 0]], ['Sweet', 'Vanilla, honey', '#E5D2A2', '#15181A', [1, 2]], ['Warm', 'Cinnamon, amber', '#8A3B1C', '#fff', [1, 3]], ['Woody', 'Forest, dry earth', '#B98251', '#15181A', [3]]];
  FAMILIES.forEach(([name, like, c, t, inside], i) => {
    const box = made('button', { type: 'button', style: `--c:${c};--t:${t};--w:${[84, 91, 87, 96, 93, 100][i]}%;--x:${[-4, 8, -6, 5, -3, 2][i]}px` }, made('strong', {}, name), made('small', {}, like));
    box.onclick = () => {
      if (pile.classList.contains('busy')) return;
      pile.classList.add('busy');
      box.classList.add('up');
      setTimeout(() => {
        const close = made('button', { type: 'button', class: 'close', 'aria-label': 'Close the box', onclick: () => { opened.hidden = true; box.focus(); } }, '×');
        const rows = inside.map((n) => {
          const [id, cologne, brand] = COLOGNES[n];
          return made('li', {}, picture(id, 'none'), made('div', {}, made('b', {}, cologne), made('br'), brand));
        });
        opened.replaceChildren(made('header', { style: `--c:${c};--t:${t}` }, made('div', {}, made('strong', {}, name), made('br'), like), close), made('ul', {}, ...rows));
        opened.hidden = false;
        pile.classList.remove('busy');
        box.classList.remove('up');
        close.focus({ preventScroll: true });
      }, still.matches ? 0 : 420);
    };
    pile.append(box);
  });
}

// Collection
const shelf = $('.shelf');
if (shelf) {
  const title = $('[data-title]', shelf);
  const things = COLOGNES.map(([id, name, brand, , c, t], n) => {
    const img = picture(id, 'none');
    const b = made('button', { type: 'button', class: 'thing', style: `--n:${n};--c:${c};--t:${t}`, 'aria-label': `${name}, ${brand}` }, made('span', { class: 'carton' }, name), img);
    b.onclick = () => {
      const out = !b.classList.contains('out');
      rest();
      if (!out) return;
      b.classList.add('out');
      img.src = `img/demo/${id}-box.webp`;
      title.textContent = `${name}, ${brand}`;
    };
    return b;
  });
  const rest = () => {
    title.textContent = 'Your shelf';
    things.forEach((b, n) => { b.classList.remove('out'); $('img', b).src = `img/demo/${COLOGNES[n][0]}-none.webp`; });
  };
  $('.stage', shelf).append(...things);
  for (const b of $$('.switch button', shelf)) b.onclick = () => {
    rest();
    shelf.dataset.view = b.dataset.view;
    for (const o of $$('.switch button', shelf)) o.setAttribute('aria-pressed', o === b);
  };
}

// News
const rack = $('.rack');
if (rack) {
  const inside = $('.inside');
  COLOGNES.forEach(([id, name, brand, notes, c, t], i) => {
    const mag = made('button', { type: 'button', class: 'mag', style: `--c:${c};--t:${t}` }, made('strong', {}, name), picture(id, 'none'), made('small', {}, `€${[24, 31, 19, 27][i]}`));
    mag.onclick = () => {
      const close = made('button', { type: 'button', class: 'close', 'aria-label': 'Close the magazine', onclick: () => { inside.hidden = true; mag.focus(); } }, '×');
      inside.replaceChildren(
        made('div', { class: 'cover-top', style: `--c:${c}` }, picture(id, 'pair', name), close),
        made('div', { class: 'sheet' }, made('b', {}, name), made('span', {}, brand)),
        made('div', { class: 'smells-mini', style: 'margin:0' }, ...smells(notes)),
        made('div', { class: 'turn', style: `--c:${c}`, 'aria-hidden': 'true' }),
      );
      inside.hidden = false;
      close.focus({ preventScroll: true });
    };
    rack.append(mag);
  });
}

// The box of the section being read stands up.
const links = $$('.boxes a');
if (links.length) {
  const seen = new IntersectionObserver((all) => {
    for (const e of all) if (e.isIntersecting) for (const a of links) a.toggleAttribute('aria-current', a.hash === `#${e.target.id}`);
  }, { rootMargin: '-45% 0px -50% 0px' });
  for (const a of links) seen.observe($(a.hash));
}
