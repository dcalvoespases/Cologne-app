import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View, type GestureResponderEvent, type ViewStyle } from 'react-native';
import { Icon } from '@/components/icons';
import { Field, IconButton, NumberField, T } from '@/components/ui';
import { money, shortDate } from '@/i18n';
import { ApiError, type Answer, type Card, type Cologne } from '@/lib/api';
import { INK, strip } from '@/lib/colour';
import { isLooking, useStore } from '@/lib/store';
import { QUIET } from '@/lib/theme';
import { Drawing, Sign, Tree } from './Drawing';
import { PriceColumns } from './PriceColumns';
import { Row, Wall } from './Wall';
import { LookButton } from './buttons';
import { Choice } from './choices';
import { ownSmells } from './columns';
import { SIGNS, type Shape } from './drawings';
import { FlaskArt } from './flask';
import { Press, WORDS_FIT, useMargin } from './press';
import { SmellBlock } from './smell';
import { knownSmells, shapeOf, signOf, tintOf } from './smells';
import { capital, lineOf, percent, seasonsText } from './words';

/** Everything about a cologne under its panel. `whole`: with the server's record; without it only what the phone keeps. */
export default function CologneMore({ c, whole }: { c: Cologne; whole: boolean }) {
  const { t } = useTranslation();
  const { entries, settings, setSettings } = useStore();
  const { expert } = settings;
  const owned = entries[c.id]?.status === 'owned', real = !c.own?.fake;
  const also = expert ? c.seasons.slice(2) : [];
  const similar = c.similar.filter((x) => !c.clones.some((k) => k.id === x.id)).slice(0, expert ? undefined : 4);
  const shops = [...(c.officialUrl ? [{ name: t('cologne.official'), url: c.officialUrl }] : []), ...c.buy, ...(expert && c.scentoUrl ? [{ name: t('cologne.openScento'), url: c.scentoUrl }] : [])];
  const shares = Object.fromEntries(c.similar.map((x) => [x.id, x.shared]));

  return (
    <>
      {c.own && entries[c.id] ? <Lookup id={c.id} name={c.name} /> : null}
      {real && (c.longevity || c.projection) ? (
        <Side style={styles.facts}>
          {c.longevity ? <Answered drawing={<Drops on={c.longevity} />} title={t(`cologne.lasts.${c.longevity}`)} text={t('cologne.longevity')} n={c.longevity} /> : null}
          {c.projection ? <Answered drawing={<Reach on={c.projection} />} title={t(`cologne.reach.${c.projection}`)} text={t('cologne.projection')} n={c.projection} /> : null}
        </Side>
      ) : null}
      {real && (c.occasions.length || also.length) ? (
        <Side style={styles.good}>
          {c.occasions.length ? (
            <View accessible accessibilityLabel={`${t('cologne.goodFor')}: ${c.occasions.map((o) => t(`occasion.${o}`)).join(', ')}`}>
              <T v="caption" tone="muted">{t('cologne.goodFor')}</T>
              <View style={styles.labels}>{c.occasions.map((o) => <View key={o} style={styles.label}><T bold>{t(`occasion.${o}`)}</T></View>)}</View>
            </View>
          ) : null}
          {also.length ? (
            <View accessible accessibilityLabel={`${t('cologne.alsoWear')}: ${seasonsText(also)}`}>
              <T v="caption" tone="muted">{t('cologne.alsoWear')}</T>
              <View style={styles.also}>{also.map((s) => <Tree key={s} season={s} width={26} height={35} />)}<T bold>{seasonsText(also)}</T></View>
            </View>
          ) : null}
        </Side>
      ) : null}

      {real ? <ForLess c={c} expert={expert} /> : null}

      {owned || whole ? (
        <>
          <Title>{t('cologne.details')}</Title>
          <Side><Choice label={t('cologne.details')} value={expert ? 'expert' : 'simple'} onChange={(v) => setSettings({ expert: v === 'expert' })} options={[{ value: 'simple', label: t('view.simple') }, { value: 'expert', label: t('view.expert') }]} /></Side>
        </>
      ) : null}
      {expert && real ? <DryDown c={c} /> : null}
      {owned ? <MyBottle c={c} expert={expert} /> : null}
      <Facts c={c} expert={expert} owned={owned} />
      {c.reputation || (expert && c.description) ? (
        <>
          <Title>{t('cologne.opinion')}</Title>
          <Side style={styles.gap}>
            {c.reputation ? <T>{c.reputation}</T> : null}
            {expert && c.description ? <><T>{c.description}</T><T v="caption" tone="muted">{t('cologne.fromScento')}</T></> : null}
          </Side>
        </>
      ) : null}

      {similar.length ? (
        <>
          <Title>{t('cologne.similar')}</Title>
          <Wall items={similar} line={(x) => (expert && shares[x.id].length ? t('cologne.shares', { notes: shares[x.id].join(', ').toLowerCase() }) : lineOf(x))} />
        </>
      ) : null}
      {shops.length ? (
        <>
          <Title>{t('cologne.buy')}</Title>
          {shops.map((s) => <Press key={s.url} href={s.url} external accessibilityLabel={s.name}><Side style={styles.shop}><T bold style={styles.grow}>{s.name}</T><Icon name="external" color={INK} size={20} /></Side></Press>)}
        </>
      ) : null}
    </>
  );
}

/** Text keeps the side margin; blocks touch the edges. */
const Side = ({ style, children }: { style?: ViewStyle; children: ReactNode }) => <View style={[{ paddingHorizontal: useMargin() }, style]}>{children}</View>;
const Title = ({ children }: { children: string }) => <Side style={styles.title}><T v="section" accessibilityRole="header">{children}</T></Side>;

/** How the search of one added by hand stands, when there is something to say or to choose. */
function Lookup({ id, name }: { id: string; name: string }) {
  const { t } = useTranslation();
  const { cards, answer } = useStore();
  const look = cards[id]?.lookup;
  const [busy, setBusy] = useState(false), [failed, setFailed] = useState('');
  if (!look) return null;
  const say = (a: Answer) => {
    setBusy(true); setFailed('');
    answer(id, a).catch((e) => setFailed(e instanceof ApiError && e.code === 'offline' ? 'offline' : 'error')).finally(() => setBusy(false));
  };
  const { state, options, found, nextTry } = look;
  const problem = failed ? <Side><T bold accessibilityLiveRegion="assertive">{t(`common.${failed}Title`)}</T></Side> : null;
  if (options.length) {
    return (
      <>
        <Title>{t('identify.which')}</Title>
        <View style={busy && styles.busy}>
          {options.map((o) => (
            <Row key={o.ref} item={{ id: o.ref, name: o.name, brand: o.brand, accords: [], picture: o.picture } as unknown as Card} line={[o.brand, o.concentration && t(`concentration.${o.concentration}`, { defaultValue: o.concentration })].filter(Boolean).join(', ')}
              onPress={() => { if (!busy) say({ action: 'accept', ref: o.ref }); }} />
          ))}
        </View>
        <Side style={styles.gap}><LookButton kind="outline" label={t('lookup.none')} busy={busy} onPress={() => say({ action: 'none' })} /></Side>
        {problem}
      </>
    );
  }
  if (state === 'found') {
    return (
      <>
        <Side style={styles.found}>
          {found && found.name.toLowerCase() !== name.toLowerCase() ? <T v="second" tone="muted" style={styles.grow}>{t('lookup.foundAs', found)}</T> : null}
          <LookButton kind="quiet" label={t('lookup.wrong')} busy={busy} onPress={() => say({ action: 'wrong' })} />
        </Side>
        {problem}
      </>
    );
  }
  // Running now: the panel says so.
  if (isLooking(cards[id])) return null;
  return (
    <>
      <Side style={styles.gap}>
        <T bold>{t('lookup.notFound')}</T>
        <T>{[nextTry && t('lookup.keeps'), t('lookup.checkName')].filter(Boolean).join(' ')}</T>
        <LookButton kind="outline" label={t('lookup.again')} busy={busy} onPress={() => say({ action: 'again' })} />
      </Side>
      {problem}
    </>
  );
}

const Drop = ({ on, size }: { on: boolean; size: number }) => <Drawing box="9 3 46 60" shapes={SIGNS.amber.slice(1) as Shape[]} on={on} width={size} height={size * 1.36} />;
const Drops = ({ on }: { on: number }) => <View style={styles.drops}>{[1, 2, 3, 4, 5].map((i) => <Drop key={i} on={i <= on} size={22} />)}</View>;
/** A person, and how far around them others smell it. */
const Reach = ({ on }: { on: number }) => (
  <Drawing box="0 0 122 30" width={122} height={30} shapes={[
    ['#15181A', 'M9 2a6 6 0 1 0 0 12a6 6 0 0 0 0-12zM0 30c0-9 3-14 9-14s9 5 9 14z'],
    ...[1, 2, 3, 4, 5].map((i): Shape => [`s4.5${i <= on ? '#D9780F' : '#D5DADD'}`, `M${10 + i * 17} ${15 - i * 2.6}q${3 + i * 1.6} ${i * 2.6} 0 ${i * 5.2}`]),
  ]} />
);
function Answered({ drawing, title, text, n }: { drawing: ReactNode; title: string; text: string; n: number }) {
  const { t } = useTranslation();
  const { settings } = useStore();
  return (
    <View accessible accessibilityLabel={`${text}: ${title}, ${t('cologne.outOf', { n })}`} style={styles.half}>
      {drawing}
      <T bold style={styles.answer}>{title}</T>
      <T v="caption" tone="muted">{text}{settings.expert ? `, ${t('cologne.outOf', { n })}` : ''}</T>
    </View>
  );
}

/** The same smell at other prices: the dearest is the tallest. Those without a price, and the rest, are rows. */
function ForLess({ c, expert }: { c: Cologne; expert: boolean }) {
  const { t } = useTranslation();
  const saves = c.original?.price && c.price ? c.original.price - c.price : 0;
  const [all, setAll] = useState(false);
  const { clones } = c; // the well-known ones first
  const standing = [...(c.original ? [c.original] : []), c, ...clones].filter((x) => x.price != null).slice(0, 3);
  const columns = c.price != null && standing.length > 1 ? standing : [];
  const rows = [...(c.original ? [c.original] : []), ...clones].filter((x) => !columns.includes(x));
  const unknown = expert && c.kind === 'clone' && !c.original;
  if (!c.original && !clones.length && !unknown) return null;
  return (
    <>
      <Title>{t(c.original ? 'cologne.original' : unknown ? 'cologne.clones' : 'cologne.forLess')}</Title>
      {columns.length ? <PriceColumns items={columns} here={c.id} /> : null}
      {rows.length ? <View style={columns.length ? styles.rows : undefined}>{rows.slice(0, all ? undefined : 3).map((x) => <Row key={x.id} item={x} />)}</View> : null}
      {rows.length > 3 && !all ? <Side><LookButton kind="quiet" label={`${t('common.more')} (${rows.length - 3})`} a11yLabel={`${t('cologne.clones')}: ${t('common.more')}`} onPress={() => setAll(true)} /></Side> : null}
      <Side style={styles.after}><T v="second" tone="muted">{unknown ? t('cologne.cloneUnknown', { brand: c.brand }) : `${[saves > 0 && t('cologne.saves', { price: money(saves) }), t('cologne.cloneNote')].filter(Boolean).join('. ')}.`}</T></Side>
    </>
  );
}

/** What you smell first, later and last: each block taller than the one before, because it stays longer. */
function DryDown({ c }: { c: Cologne }) {
  const { t } = useTranslation();
  const margin = useMargin();
  const bands = (['top', 'heart', 'base'] as const).filter((k) => c[k].length);
  const smells = ownSmells(bands.map((k) => c[k].flatMap((note) => c.noteSmells?.[note] ?? [])));
  if (!bands.length) return null;
  return (
    <>
      <Title>{t('cologne.drydown')}</Title>
      {bands.map((k, i) => {
        const [ground, ink] = strip(smells[i] ? signOf(smells[i])![0] : QUIET), height = { top: 88, heart: 112, base: 176 }[k], sign = Math.min(128, height * 0.9), color = { color: ink };
        return (
          <View key={k} accessible accessibilityLabel={`${t(`cologne.${k}`)}, ${t(`cologne.${k}Time`)}: ${c[k].join(', ')}`} style={[styles.band, { minHeight: height, backgroundColor: ground, paddingLeft: margin }]}>
            {smells[i] ? <Sign word={smells[i]} size={sign} style={styles.bandSign} /> : null}
            <T bold style={[styles.answer, color]}>{t(`cologne.${k}`)}</T>
            <T v="caption" style={color}>{capital(t(`cologne.${k}Time`))}</T>
            <T style={[styles.notes, color]}>{capital(c[k].join(', ').toLowerCase())}</T>
          </View>
        );
      })}
      <Side style={styles.after}><T v="caption" tone="muted">{t({ scento: 'cologne.notesVerified', brand: 'cologne.notesBrand', curated: 'cologne.notesCurated' }[c.notesSource])}</T></Side>
    </>
  );
}

function Facts({ c, expert, owned }: { c: Cologne; expert: boolean; owned: boolean }) {
  const { t } = useTranslation();
  const all = knownSmells(c.accords, 99), other = c.accords.filter((a) => !signOf(a));
  const facts = [
    owned && c.price && [t('cologne.price'), t(c.size ? 'cologne.approx' : 'cologne.approxAny', { price: money(c.price), size: c.size })],
    ...(expert ? [
      c.sizes.length && [t('cologne.sizes'), `${c.sizes.join(', ')} ml`],
      c.concentration && [t('cologne.concentration'), t(`concentration.${c.concentration}`, { defaultValue: c.concentration })],
      c.perfumer && [t('cologne.perfumer'), c.perfumer],
      c.year && [t('cologne.year'), String(c.year)],
      other.length && [t('cologne.accords'), other.join(', ')],
    ] : []),
  ].filter((f): f is string[] => !!f);
  return (
    <>
      {expert && all.length > 3 ? (
        <>
          <Title>{t('cologne.accords')}</Title>
          <View style={styles.smells}>{all.map((w, i) => <SmellBlock key={w} word={w} height={72} sign={{ size: 56 }} first={i % 2 === 0} style={styles.smell} />)}</View>
        </>
      ) : null}
      {facts.length ? (
        <Side style={styles.list}>
          {facts.map(([label, value]) => <View key={label} accessible accessibilityLabel={`${label}: ${value}`} style={styles.fact}><T tone="muted" style={styles.factLabel}>{label}</T><T bold style={styles.grow}>{value}</T></View>)}
        </Side>
      ) : null}
    </>
  );
}

function MyBottle({ c, expert }: { c: Cologne; expert: boolean }) {
  const { t } = useTranslation();
  const { entries, cards, update } = useStore();
  const e = entries[c.id], set = (patch: Partial<typeof e>) => update(c.id, patch);
  const worn = e.wornCount ?? 0, praise = e.compliments ?? 0;
  return (
    <>
      <Title>{t('cologne.mine')}</Title>
      <Side style={styles.mine}>
        <View style={styles.facts0}>
          <View style={styles.half} accessible accessibilityLabel={[t('cologne.woreCount', { count: worn }), e.lastWorn && t('cologne.lastWorn', { date: shortDate(e.lastWorn) })].filter(Boolean).join('. ')}>
            <T v="count">{worn}</T><T bold>{t('cologne.wornLabel', { count: worn })}</T>
            {e.lastWorn ? <T v="caption" tone="muted">{t('cologne.lastWorn', { date: shortDate(e.lastWorn) })}</T> : null}
          </View>
          <View style={styles.half} accessibilityLiveRegion="polite">
            <T v="count">{praise}</T><T bold>{t('cologne.complimentLabel', { count: praise })}</T>
            <LookButton kind="outline" style={styles.praise} label={t('cologne.compliment')} onPress={() => set({ compliments: praise + 1 })} />
          </View>
        </View>

        <View>
          <T bold>{t('cologne.rating')}</T>
          <View style={styles.rate}>
            {[1, 2, 3, 4, 5].map((n) => (
              // Tapping the chosen number again clears the rating.
              <Pressable key={n} accessibilityRole="button" accessibilityLabel={t('cologne.rate', { n })} aria-pressed={e.rating === n} onPress={() => set({ rating: e.rating === n ? undefined : n })} style={styles.drop}>
                <Drop on={(e.rating ?? 0) >= n} size={34} />
              </Pressable>
            ))}
          </View>
          {e.rating ? <T v="caption" tone="muted">{t('cologne.clearRating')}</T> : null}
        </View>

        <HowFull left={e.left} item={{ ...c, ...cards[c.id] }} onChange={(left) => set({ left })} />

        <View style={styles.facts0}>
          <View style={styles.field}><NumberField label={t('cologne.bottleSize')} value={e.bottleSize} onChange={(bottleSize) => set({ bottleSize })} /></View>
          {expert || e.pricePaid ? <View style={styles.field}><NumberField label={t('cologne.pricePaid')} value={e.pricePaid} onChange={(pricePaid) => set({ pricePaid })} /></View> : null}
        </View>
        {/* Once a note was started it stays, even emptied, so the box never vanishes while typing. */}
        {expert || e.note != null ? (
          <View style={styles.gap0}>
            <T v="caption" tone="muted">{t('cologne.note')}</T>
            <Field multiline value={e.note ?? ''} onChangeText={(note) => set({ note })} placeholder={t('cologne.notePlaceholder')} accessibilityLabel={t('cologne.note')} maxLength={2000} style={styles.note} />
          </View>
        ) : null}
      </Side>
    </>
  );
}

const FLASK = 96;
/** The liquid follows the finger in steps of 10 %; the buttons do the same. */
function HowFull({ left, item, onChange }: { left?: number; item: Card; onChange: (left: number) => void }) {
  const { t } = useTranslation();
  const now = Math.round((left ?? 1) * 10), set = (n: number) => { const v = Math.min(10, Math.max(0, n)); if (v !== now || left == null) onChange(v / 10); };
  const touch = (e: GestureResponderEvent) => set(Math.round((1 - e.nativeEvent.locationY / FLASK) * 11));
  return (
    <View style={styles.full}>
      <View onStartShouldSetResponder={() => true} onResponderTerminationRequest={() => false} onResponderGrant={touch} onResponderMove={touch} style={styles.hold}><FlaskArt shape={shapeOf(item)} fill={tintOf(item)} level={left ?? 0} height={FLASK} /></View>
      <View style={styles.grow}>
        <T bold>{t('cologne.howFull')}</T>
        <View style={styles.steps}>
          <IconButton icon="minus" label={`${t('cologne.howFull')}: ${t('common.less')}`} onPress={() => set(now - 1)} />
          <View accessibilityLiveRegion="polite" style={styles.amount}><T v={left == null ? 'caption' : 'section'}>{left == null ? t('cologne.howFullUnset') : percent(now / 10)}</T></View>
          <IconButton icon="add" label={`${t('cologne.howFull')}: ${t('common.more')}`} onPress={() => set(now + 1)} />
        </View>
        <T v="caption" tone="muted">{t('cologne.howFullHelp')}</T>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  title: { paddingTop: 32, paddingBottom: 12 },
  gap: { gap: 8, paddingTop: 12 },
  gap0: { gap: 4 },
  grow: { flex: 1, minWidth: 0 },
  half: { flexGrow: 1, flexShrink: 1, flexBasis: 140, ...WORDS_FIT },
  // A box to type in has a wide shortest width of its own.
  field: { flexGrow: 1, flexShrink: 1, flexBasis: 140, minWidth: 0 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: 16, paddingTop: 20 },
  facts0: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  answer: { marginTop: 6, lineHeight: 20 },
  good: { paddingTop: 24, gap: 16 },
  labels: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  label: { minHeight: 40, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 12, backgroundColor: QUIET, justifyContent: 'center' },
  also: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, marginTop: 6 },
  drops: { flexDirection: 'row', gap: 3 },
  found: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  busy: { opacity: 0.5 },
  rows: { marginTop: 16 },
  after: { paddingTop: 12 },
  band: { paddingTop: 6, paddingBottom: 12, paddingRight: 120, overflow: 'hidden' },
  bandSign: { position: 'absolute', right: 4, bottom: -14 },
  notes: { marginTop: 4 },
  smells: { flexDirection: 'row', flexWrap: 'wrap' },
  smell: { flexBasis: '50%' },
  list: { paddingTop: 20, gap: 8 },
  fact: { flexDirection: 'row', gap: 12 },
  factLabel: { flexBasis: 104, flexShrink: 0, ...WORDS_FIT },
  shop: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12 },
  mine: { gap: 24 },
  praise: { marginTop: 8, alignSelf: 'flex-start' },
  rate: { flexDirection: 'row', gap: 4, marginLeft: -7 },
  drop: { width: 48, height: 56, alignItems: 'center', justifyContent: 'center' },
  full: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  hold: { touchAction: 'none', cursor: 'ns-resize' } as unknown as ViewStyle,
  steps: { flexDirection: 'row', alignItems: 'center', gap: 4, marginLeft: -12 },
  amount: { minWidth: 60, alignItems: 'center', flexShrink: 1 },
  note: { minHeight: 96, textAlignVertical: 'top' },
});
