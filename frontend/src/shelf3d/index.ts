// The 3D shelf, in a file of its own (three.js is heavy): load it with import('@/shelf3d').
import type { Season } from '@/lib/theme';
import type { PortraitOn } from '@/look/portraits';
import { forgetReliefs } from './bottles.js';
import { forgetGrain } from './boxes.js';
import type { ShelfBottle } from './data';
import { fontsReady } from './fonts.js';
import { forgetPlain } from './materials.js';
import { portrait } from './portraits.js';
import { mount as mountShelf } from './shelf-21.js';
import { forgetBlobs } from './studio.js';

export type Mode = 'shelf' | 'row';
/** What the page's words and buttons cover at the top and at the bottom, in px. */
export interface Insets { top: number; bottom: number }

export interface Host {
  /** In the order they stand. Give a new list when anything changes. */
  bottles: ShelfBottle[]; season: Season; insets: Insets;
  /** Where it was when it was closed. */
  mode: Mode; scroll?: number; front?: string;
  /** What the list of bottles is called, for screen readers. */
  label: string;
  /** A phone that asks for less movement. */
  reduced: boolean;
  /** What is behind the page's words now, so they can be light or dark. */
  tone: (is: 'light' | 'dark') => void;
  /** A bottle was tapped and comes out. Gives how many px the facts will cover at the bottom. */
  open: (id: string) => number;
  /** It was put back from inside the picture. */
  close: () => void;
  /** The phone took the graphics away. */
  lost: () => void;
}

export interface Shelf {
  set: (changes: Partial<Pick<Host, 'bottles' | 'season' | 'insets' | 'label'>>) => void;
  go: (mode: Mode) => void;
  open: (id: string | null, covered?: number) => void;
  /** While searching: the others fade. null: all of them. */
  show: (ids: string[] | null) => void;
  /** Out of sight: nothing is drawn until it is back. */
  away: (yes: boolean) => void;
  where: () => { scroll: number; front?: string };
  /** What is on the screen, as a plain picture to leave there while the shelf is closed. */
  still: () => HTMLCanvasElement;
  /** Nobody is touching it and nothing moves: time to draw portraits. */
  quiet: () => boolean;
  portrait: (b: ShelfBottle, on: PortraitOn) => Promise<Blob | null>;
  dispose: () => void;
}

/** Puts the shelf inside `el`, which sets its size. Fails when the phone can't draw in 3D. Only one may be alive at a time. */
export async function mount(el: HTMLElement, host: Host): Promise<Shelf> {
  await fontsReady();
  const shelf = await mountShelf(el, host), canvas = el.querySelector('canvas')!;
  canvas.addEventListener('webglcontextlost', host.lost);
  return {
    ...shelf,
    portrait: (b, on) => portrait(shelf.studio, b, on, shelf.quiet),
    dispose() {
      canvas.removeEventListener('webglcontextlost', host.lost);
      shelf.dispose();
      // What all bottles and boxes share would keep the old graphics in memory.
      forgetReliefs(); forgetGrain(); forgetPlain(); forgetBlobs();
    },
  };
}
