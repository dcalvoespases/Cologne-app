// Development only (app/look.tsx): every piece on one page, to compare with the drawings. All names here are made up.
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { LANGUAGES } from '@/i18n';
import type { Card, LiveCard } from '@/lib/api';
import { groundTone, heroGround } from '@/lib/colour';
import { useStore, type Entry } from '@/lib/store';
import { SEASONS, SEASON_TONES, type Season } from '@/lib/theme';
import { Field, T } from '@/components/ui';
import {
  BlockChoice, Bottle, Choice, CologneButton, ErrorNote, Blotters, FlaskArt, Landscape, LookButton, Note, Panel, Row, SHAPE_NAMES, SIGNS, Seasons, Sheet, Sign, SmellBlock,
  SmellBlocks, Tree, Wall, useCloseSheet, useMargin,
} from './index';

const card = (id: string, name: string, brand: string, accords: string[], more: Partial<LiveCard> = {}): LiveCard => ({
  id, name, brand, year: null, kind: 'designer', cloneOf: null, accords, seasons: ['autumn', 'winter'], price: 45, size: 100, concentration: null, picture: false, tint: null,
  smells: accords.slice(0, 3), when: 'day', like: null, left: null, worn: 0, lastWorn: null, lookup: null, ...more,
}) as LiveCard;
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
const own = (item: Card, more: Partial<Entry> = {}): Entry => ({ id: item.id, status: 'owned', addedAt: daysAgo(90), snapshot: item, ...more });

const like = { id: 'x', name: 'Marea Alta', brand: 'Casa Norte' };
const PANELS: [LiveCard, Partial<Entry> | null][] = [
  [card('p1', 'Lumbre', 'Casa Norte', ['fruity', 'cinnamon', 'woody'], { tint: '#7A4B2A', like, own: undefined }), { left: 0.8, bottleSize: 100, wornCount: 6, lastWorn: daysAgo(9) }],
  [card('p2', 'Viento del Norte Edición Limitada', 'Taller Sur', ['aquatic', 'citrus'], { tint: '#2F8F9B', like, seasons: ['spring', 'summer'], when: 'both' }), { left: 0.5, bottleSize: 200, wornCount: 1, lastWorn: daysAgo(120) }],
  [card('p3', 'Piel Clara', 'Taller Sur', ['musky'], { tint: '#D8DCE0', seasons: ['summer'], when: 'evening' }), { left: 1, bottleSize: 50 }],
  [card('p4', 'Noche de Junio', '', [], { own: { shape: 'round', color: '#5F95B8', fake: false }, seasons: [], when: null, lookup: { state: 'searching', nextTry: null, options: [], found: null } }), { left: 1 }],
  [card('p5', 'Bruma', 'Casa Norte', [], { own: { shape: 'slab', color: '#1F2A55', fake: true } }), { left: 0.9, wornCount: 1, lastWorn: daysAgo(210) }],
  [card('p6', 'Sal y Limón', 'Casa Norte', ['warm spicy', 'fresh spicy', 'powdery'], { tint: '#F1DCA6', price: 115 }), null],
];
const WALL = [
  card('w1', 'Lumbre', 'Casa Norte', ['fruity', 'cinnamon', 'woody'], { tint: '#7A4B2A' }), card('w2', 'Marea Alta', 'Taller Sur', ['aquatic', 'citrus', 'salty']),
  card('w3', 'Un nombre de colonia bastante largo', 'Perfumería del Mercado', ['oud', 'warm spicy', 'amber']), card('w4', 'Jardín', '', [], { own: { shape: 'tall', color: '#3F7A5A', fake: false }, price: null }),
  card('w5', 'Violeta', 'Casa Norte', ['violet', 'powdery']),
];

function Inside() {
  const close = useCloseSheet();
  const [season, setSeason] = useState<Season | undefined>('winter');
  return <View style={{ gap: 16 }}><Seasons on={season ? [season] : []} onPick={setSeason} /><LookButton kind="quiet" label="Close by a button inside" onPress={() => close()} /></View>;
}

/** Adds, renames and answers against the test server, to see the list change by itself. */
function TryStore() {
  const { add, change, answer, cards } = useStore();
  const [name, setName] = useState('Hoja Inventada'), [id, setId] = useState(''), [said, setSaid] = useState('');
  const run = (what: () => Promise<unknown>) => { what().then(() => setSaid('ok'), (e: { code?: string }) => setSaid(e.code ?? 'failed')); };
  return (
    <View style={{ padding: 20, gap: 8 }}>
      <Field nativeID="try-name" value={name} onChangeText={setName} accessibilityLabel="Name" />
      <LookButton label="Try add" onPress={() => run(async () => setId(await add({ name, shape: 'tall', color: '#5F95B8', fake: false })))} />
      <LookButton label="Try rename" onPress={() => run(() => change(id, { name }))} />
      <LookButton label="Try wrong" onPress={() => run(() => answer(id, { action: 'wrong' }))} />
      <T nativeID="try-said">{`${said} ${cards[id]?.name ?? ''} | ${cards[id]?.brand ?? ''} | ${cards[id]?.lookup?.state ?? ''}`}</T>
    </View>
  );
}

export default function Preview() {
  const margin = useMargin();
  const { settings, setSettings, entries } = useStore();
  const [open, setOpen] = useState(false), [pick, setPick] = useState<string | undefined>('b'), [detail, setDetail] = useState('simple');
  const real = Object.values(entries).map((e) => e.snapshot);
  const title = (text: string) => <T v="section" style={{ paddingHorizontal: margin, paddingTop: 32, paddingBottom: 12 }}>{text}</T>;
  return (
    <ScrollView style={{ backgroundColor: '#FFFFFF' }}>
      <View nativeID="top" style={{ padding: margin, gap: 12 }}>
        <Choice label="Language" value={settings.language ?? 'en'} onChange={(language) => setSettings({ language })} options={LANGUAGES.map((l) => ({ value: l.code, label: l.name }))} />
      </View>
      <View nativeID="scene" style={{ height: 430, backgroundColor: heroGround('#7A4B2A') }}>
        <Landscape season="winter" part="day" /><Bottle item={WALL[0]} height={300} style={{ position: 'absolute', right: 20, bottom: 30 }} />
      </View>
      {PANELS.map(([item, entry]) => <View key={item.id} nativeID={item.id} style={{ borderBottomWidth: 24, borderColor: '#4B4E50' }}><Panel item={item} entry={entry ? own(item, entry) : undefined} part="day" onClose={() => {}} /></View>)}
      <View nativeID="wall">{title('Wall')}<Wall items={WALL} /></View>
      <View nativeID="rows">{title('Rows')}{WALL.map((w) => <Row key={w.id} item={w} />)}</View>
      <View nativeID="real">{title('From the test server')}<TryStore /><Wall items={real} />{real.map((r) => <Panel key={r.id} item={r} part="day" />)}</View>
      <View nativeID="choices">
        {title('Choices')}
        <View style={{ paddingHorizontal: margin, gap: 12, paddingBottom: 16 }}>
          <Choice label="Occasion" value={pick} onChange={setPick} clear options={[['a', 'Work'], ['b', 'Casual'], ['c', 'Date'], ['d', 'Night out'], ['e', 'Formal']].map(([value, label]) => ({ value, label }))} />
          <CologneButton tint="#7A4B2A" label="In its colour" onPress={() => {}} /><LookButton label="Ink" icon="camera" onPress={() => setOpen(true)} a11yLabel="Open the sheet" />
          <LookButton kind="outline" label="Outline" onPress={() => {}} /><LookButton label="Off" disabled onPress={() => {}} /><LookButton label="Adding" busy onPress={() => {}} /><LookButton kind="quiet" label="Quiet" onPress={() => {}} />
        </View>
        <BlockChoice label="Season colour" value="winter" onChange={() => {}} height={118} options={SEASONS.map((s) => ({ value: s, label: s, ground: SEASON_TONES[s], picture: <Tree season={s} width={62} height={84} style={{ position: 'absolute', right: 0, bottom: -8 }} /> }))} />
        <BlockChoice label="Detail" v="label" value={detail} onChange={setDetail} height={130} options={[{ value: 'simple', label: 'Simple', detail: 'Ripe fruit', picture: <Sign word="fruity" size={104} style={{ position: 'absolute', right: -8, bottom: -16 }} /> }, { value: 'expert', label: 'Expert', detail: 'Pineapple, birch', ground: '#A3243F' }]} />
        <View style={{ flexDirection: 'row' }}><SmellBlock word="citrus" label="Fresh" detail="Lemon, sea air, clean laundry" v="section" height={138} grow={1.18} first sign={{ size: 112, right: -10, bottom: -22 }} onPress={() => {}} /><SmellBlock word="floral" label="Floral" detail="Roses, violets, soft powder" v="section" height={138} sign={{ size: 112, right: -10, bottom: -22 }} on onPress={() => {}} /></View>
      </View>
      <View nativeID="notes" style={{ gap: 24 }}>{title('Notes')}<Note title="Nothing found" body="Take one away and you will see more." action={<LookButton label="Clear filters" onPress={() => {}} />} picture={<Blotters on={false} size={120} />} /><ErrorNote code="offline" onRetry={() => {}} /><SmellBlocks words={['not a word']} /></View>
      <View nativeID="signs">{title('All smells')}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{Object.keys(SIGNS).map((w) => <SmellBlock key={w} word={w} style={{ flexBasis: '33.33%', maxWidth: '33.34%' }} />)}</View>
        <View style={{ flexDirection: 'row', gap: 8, padding: margin, backgroundColor: groundTone('#5F95B8', 0.8) }}>{SHAPE_NAMES.map((s, i) => <FlaskArt key={s} shape={s} height={90} fill="#5F95B8" level={(i + 1) / 5} />)}</View>
      </View>
      {open ? <Sheet title="Filters" onClose={() => setOpen(false)} footer={<LookButton label="Show 214 colognes" onPress={() => {}} />}><Inside /></Sheet> : null}
    </ScrollView>
  );
}
