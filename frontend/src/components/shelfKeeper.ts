// Keeps the 3D shelf alive only while it is looked at, outside React's drawing. Used by ShelfView.web.tsx.
import type { Insets, Mode, Shelf } from '@/shelf3d';
import type { ShelfBottle } from '@/shelf3d/data';
import type { Season } from '@/lib/theme';
import type { PortraitOn } from '@/look/portraits';

export type ShelfState = 'wait' | 'ready' | 'failed';
export interface Wanted {
  bottles: ShelfBottle[]; season: Season; insets: Insets; mode: Mode; label: string; reduced: boolean;
  /** The bottles that match what is being searched. */
  found: string[] | null;
  openId: string | null;
  onTone: (is: 'light' | 'dark') => void; onOpen: (id: string | null) => void;
  /** The bottles' pictures for the other screens, still to be drawn. */
  missing: () => Promise<[id: string, on: PortraitOn] | undefined>; keep: (id: string, on: PortraitOn, picture: Blob) => Promise<void>;
}

const KEEP = 30_000, BACK_HOME = 700, SLOW = 4000;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function shelfKeeper(say: (s: ShelfState) => void) {
  let el: HTMLElement | null = null, shelf: Shelf | null = null, want: Wanted, has: Wanted; // has: what the shelf was last told
  let looked = false, failed = false, turn = 0, busy: Promise<unknown> = Promise.resolve(), closing = 0, pause = 0, lostAt = 0, cover = 330;
  let place: { scroll?: number; front?: string } = {}, still: HTMLCanvasElement | null = null;

  function close(leavePicture = false) {
    turn++; clearTimeout(closing); clearTimeout(pause); pause = 0;
    if (!shelf || !el) return;
    place = shelf.where();
    if (leavePicture) el.append(still = shelf.still());
    shelf.dispose(); shelf = null; el.removeAttribute('data-ready');
  }
  function fail() { close(); still?.remove(); still = null; failed = true; say('failed'); }

  function build() {
    pause = 0;
    if (!el || !looked || failed || document.hidden) return;
    const mine = ++turn, here = el, over = () => mine !== turn;
    say('wait');
    // Never two at once: a phone has room for one.
    busy = busy.then(async () => {
      if (over()) return;
      let slow = 0;
      try {
        const { mount } = await import('@/shelf3d');
        if (over()) return;
        slow = window.setTimeout(() => { if (!over()) fail(); }, SLOW);
        has = want;
        const made = await mount(here, {
          ...has, ...place,
          tone: (is) => { if (!over()) want.onTone(is); },
          open: (id) => { has = { ...has, openId: id }; want.onOpen(id); return cover; },
          close: () => { has = { ...has, openId: null }; rest(); want.onOpen(null); },
          lost: () => {
            // Once: build it again in a moment. Again within a minute: this phone can't.
            const again = Date.now() - lostAt < 60_000;
            lostAt = Date.now(); close();
            if (again) fail(); else pause = window.setTimeout(build, BACK_HOME);
          },
        });
        if (over()) return made.dispose();
        shelf = made; still?.remove(); still = null; has = { ...has, openId: null, found: null };
        here.setAttribute('data-ready', ''); say('ready'); tell();
        void drawPortraits(mine);
      } catch (e) {
        if (!over()) { console.warn('3D shelf:', e); fail(); }
      } finally { clearTimeout(slow); }
    });
  }

  /** One that was put back needs a moment before its box may change. */
  const rest = () => { clearTimeout(pause); pause = window.setTimeout(() => { pause = 0; tell(); }, BACK_HOME); };

  function tell() {
    if (!shelf) return;
    const was = has, bottles = was.bottles !== want.bottles && !same(was.bottles, want.bottles);
    // While one is out, or on its way back, the others wait for their news; unless it is the one that went away.
    const later = bottles && (pause || (was.openId && want.bottles.some((b) => b.id === was.openId)));
    has = { ...want, bottles: later ? was.bottles : want.bottles };
    const news = { ...(bottles && !later && { bottles: want.bottles }), ...(was.season !== want.season && { season: want.season }), ...(!same(was.insets, want.insets) && { insets: want.insets }), ...(was.label !== want.label && { label: want.label }) };
    if (Object.keys(news).length) shelf.set(news);
    if (was.openId !== want.openId) { shelf.open(want.openId, cover); if (!want.openId) rest(); }
    if (was.mode !== want.mode) shelf.go(want.mode);
    if (!same(was.found, want.found)) shelf.show(want.found);
  }

  /** One at a time, and only while nobody touches anything. */
  async function drawPortraits(mine: number) {
    for (let quiet = 0; mine === turn; ) {
      await wait(300);
      if (mine !== turn || !shelf) return;
      quiet = shelf.quiet() ? quiet + 1 : 0;
      if (quiet < 5) continue;
      const next = await want.missing().catch(() => undefined);
      if (!next) { quiet = -20; continue; } // nothing to draw: look again later, something may have changed
      const b = want.bottles.find((x) => x.id === next[0]);
      if (!b || mine !== turn || !shelf) { quiet = 0; continue; }
      const picture = await shelf.portrait(b, next[1]).catch(() => null);
      // A phone without room for them: don't try for ever.
      if (picture && !(await want.keep(...next, picture).then(() => true, () => false))) return;
    }
  }

  const seen = () => { if (!document.hidden && looked && !shelf && !pause) build(); };
  return {
    want(w: Wanted) { want = w; tell(); },
    /** The facts of the open bottle cover this many px. */
    covers(px: number) { if (px && px !== cover) { cover = px; if (shelf && has.openId) shelf.open(has.openId, px); } },
    look(yes: boolean) {
      if (looked === yes) return;
      looked = yes; clearTimeout(closing);
      if (shelf) shelf.away(!yes); else if (yes) build(); else turn++;
      if (!yes) closing = window.setTimeout(() => close(true), KEEP);
    },
    retry() { failed = false; lostAt = 0; build(); },
    start(node: HTMLElement) {
      el = node; document.addEventListener('visibilitychange', seen);
      return () => { document.removeEventListener('visibilitychange', seen); looked = false; close(); still?.remove(); still = null; el = null; };
    },
  };
}
