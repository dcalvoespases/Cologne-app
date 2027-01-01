import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { IconButton, Page, T, pageScroll } from '@/components/ui';
import { LANGUAGES } from '@/i18n';
import { INK, WHITE } from '@/lib/colour';
import { parseMoney } from '@/lib/money';
import { useStore, useTheme } from '@/lib/store';
import { SEASON_TONES, seasonFor, type Season } from '@/lib/theme';
import { Drawing, TREES, type Shape } from '@/look';
import { inkOn, paintFor } from '@/look/Furniture';

const LEVER = require('../../assets/images/furniture/46-lever.webp');
const BRASS = '#B98D4A', PAPER = '#FBF8F0';
// The slider's last step means no limit.
const STEP = 5, NO_LIMIT = 305;
/** `k` of the way from one colour to another. */
const mix = (from: string, to: string, k: number) => `#${[1, 3, 5].map((i) => Math.round(parseInt(from.slice(i, i + 2), 16) * (1 - k) + parseInt(to.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('')}`;

/** One brass-framed plate on the cabinet door. */
function Plate({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.plate}>
      <T v="section" accessibilityRole="header" style={styles.center}>{title}</T>
      {children}
    </View>
  );
}

/** The season's tree; chosen, its leaves take that season's own colour. */
const leaves = (season: Season, on: boolean): Shape[] => (!on ? TREES[season] : TREES[season].map(([paint, d], i) => {
  if (i < 2) return [paint, d] as const;
  const tone = i === 3 ? mix(SEASON_TONES[season], WHITE, 0.35) : SEASON_TONES[season];
  return [paint.replace(/#\w+$/, tone), d] as const;
}));

/** Two or more answers side by side; the chosen one is filled. */
function Pick<K extends string>({ label, value, options, onChange }: { label: string; value: K; options: { value: K; label: string }[]; onChange: (v: K) => void }) {
  return (
    <View role="radiogroup" accessibilityLabel={label} style={styles.pick}>
      {options.map((o) => (
        <Pressable key={o.value} accessibilityRole="radio" aria-checked={o.value === value} onPress={() => onChange(o.value)} style={[styles.answer, o.value === value && styles.filled]}>
          <T v="label" style={[styles.center, o.value === value && { color: WHITE }]}>{o.label}</T>
        </Pressable>
      ))}
    </View>
  );
}

/** The year as a line, its four seasons in the order they come, each one a part to choose. */
function Year() {
  const { t, i18n } = useTranslation();
  const { settings, setSettings, now } = useStore();
  const month = (m: number) => new Intl.DateTimeFormat(i18n.language, { month: 'short' }).format(new Date(2027, m, 15));
  const auto = settings.themeMode === 'auto';
  const current = seasonFor(now, settings.hemisphere);
  return (
    <View role="radiogroup" accessibilityLabel={t('settings.color')} style={{ gap: 12 }}>
      <Pressable accessibilityRole="radio" aria-checked={auto} onPress={() => setSettings({ themeMode: 'auto' })} style={[styles.follow, auto && styles.filled]}>
        <T v="label" style={auto && { color: WHITE }}>{t('settings.auto')}</T>
      </Pressable>
      <View style={styles.year}>
        {[11, 2, 5, 8].map((first) => {
          const season = seasonFor(new Date(2027, first, 15), settings.hemisphere);
          // Following the year, today's season is the one showing.
          const on = auto ? season === current : settings.themeMode === season;
          return (
            <Pressable key={season} accessibilityRole="radio" aria-checked={!auto && settings.themeMode === season} onPress={() => setSettings({ themeMode: season })}
              style={[styles.season, on && { backgroundColor: mix(SEASON_TONES[season], WHITE, 0.82) }]}>
              <Drawing box="0 0 40 54" shapes={leaves(season, on)} width={52} height={70} />
              <View style={[styles.line, { backgroundColor: on ? SEASON_TONES[season] : '#D8D2C4', height: on ? 10 : 6 }]} />
              <T v="caption" bold={on}>{t(`season.${season}`)}</T>
              <T v="caption" tone="muted">{`${month(first)} – ${month((first + 2) % 12)}`}</T>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** Minus and plus, a bar to slide between them, and the number itself, which can be typed. */
function Spend() {
  const { t } = useTranslation();
  const { settings, setSettings } = useStore();
  const cap = settings.spendingCap;
  // What is being typed; null while nobody types.
  const [typed, setTyped] = useState<string | null>(null);
  const put = (v: number) => { setTyped(null); setSettings({ spendingCap: v >= NO_LIMIT ? null : Math.max(STEP, v) }); };
  const name = t('settings.cap');
  const round = (sign: string, label: string, to: number, off: boolean) => (
    <Pressable accessibilityRole="button" accessibilityLabel={`${name}: ${label}`} disabled={off} onPress={() => put(to)} style={[styles.round, off && { opacity: 0.4 }]}>
      <T v="title">{sign}</T>
    </Pressable>
  );
  return (
    <View style={{ gap: 10 }}>
      <TextInput
        accessibilityLabel={`${name}. ${t('settings.capHint')}`}
        inputMode="decimal"
        selectTextOnFocus
        placeholder={t('settings.noLimit')}
        placeholderTextColor={INK}
        value={typed ?? (cap == null ? '' : String(cap))}
        onChangeText={(s) => {
          const clean = s.replace(/[^0-9.,]/g, '').slice(0, 7);
          setTyped(clean);
          setSettings({ spendingCap: parseMoney(clean) ?? null });
        }}
        onBlur={() => setTyped(null)}
        style={styles.number}
      />
      <View style={styles.spend}>
        {round('−', String((cap ?? NO_LIMIT) - STEP), (cap ?? NO_LIMIT) - STEP, cap != null && cap <= STEP)}
        {Platform.OS === 'web' ? (
          <input type="range" aria-label={name} min={STEP} max={NO_LIMIT} step={STEP} value={Math.min(cap ?? NO_LIMIT, NO_LIMIT)} onChange={(e) => put(Number(e.target.value))}
            aria-valuetext={cap == null ? t('settings.noLimit') : `${cap} €`} style={{ flex: 1, minWidth: 0, height: 44, accentColor: BRASS }} />
        ) : <View style={{ flex: 1 }} />}
        {round('+', String((cap ?? NO_LIMIT) + STEP), (cap ?? NO_LIMIT) + STEP, cap == null)}
      </View>
      <T v="second" tone="muted" style={styles.center}>{t('settings.capHint')}</T>
    </View>
  );
}

/** The inside of the cabinet door, where the switches are. */
export default function Settings() {
  const { t } = useTranslation();
  const { settings, setSettings, synced } = useStore();
  const { look } = useTheme();
  const insets = useSafeAreaInsets();
  const ink = inkOn(look);
  const tongue = settings.language ?? 'phone';
  return (
    <Page enter top={false}>
      <ScrollView {...pageScroll} style={{ backgroundColor: paintFor(look) }} contentContainerStyle={[styles.page, { paddingTop: insets.top + 16 }]}>
        <View style={styles.head}>
          <View style={styles.back}><IconButton icon="back" color={INK} label={t('common.back')} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} /></View>
          <T v="title" accessibilityRole="header" style={{ flexShrink: 1, color: ink }}>{t('settings.title')}</T>
        </View>

        <Plate title={t('settings.language')}>
          <View role="radiogroup" accessibilityLabel={t('settings.language')} style={styles.levers}>
            {[{ value: 'phone', label: t('settings.followPhone') }, ...LANGUAGES.map((l) => ({ value: l.code as string, label: l.name }))].map((l) => (
              <Pressable key={l.value} accessibilityRole="radio" aria-checked={tongue === l.value} onPress={() => setSettings({ language: l.value === 'phone' ? null : l.value as typeof settings.language })} style={styles.tongue}>
                {/* Up is on, down is off. */}
                <Image source={LEVER} contentFit="contain" style={[styles.lever, tongue !== l.value && { transform: [{ rotate: '180deg' }] }]} />
                <T v="caption" bold={tongue === l.value} style={styles.center}>{l.label}</T>
              </Pressable>
            ))}
          </View>
        </Plate>

        <Plate title={t('settings.color')}><Year /></Plate>

        <Plate title={t('settings.detail')}>
          <Pick label={t('settings.detail')} value={settings.expert ? 'expert' : 'simple'} onChange={(v) => setSettings({ expert: v === 'expert' })}
            options={[{ value: 'simple', label: t('view.simple') }, { value: 'expert', label: t('view.expert') }]} />
          <T v="second" tone="muted" style={styles.center}>{t('settings.detailBody')}</T>
        </Plate>

        <Plate title={t('settings.hemisphere')}>
          <Pick label={t('settings.hemisphere')} value={settings.hemisphere} onChange={(hemisphere) => setSettings({ hemisphere })}
            options={(['north', 'south'] as const).map((value) => ({ value, label: t(`settings.${value}`) }))} />
        </Plate>

        <Plate title={t('settings.cap')}><Spend /></Plate>

        {/* Said only when the latest changes are waiting to reach the server. */}
        {synced === false ? <T v="second" style={[styles.center, styles.foot, { color: ink }]}>{t('settings.collectionPending')}</T> : null}
        <T v="caption" style={[styles.center, styles.foot, { color: ink }]}>{t('settings.credits')}</T>
      </ScrollView>
    </Page>
  );
}

const styles = StyleSheet.create({
  page: { width: '100%', maxWidth: 560, alignSelf: 'center', gap: 16, paddingHorizontal: 14, paddingBottom: 32 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  back: { backgroundColor: WHITE, borderRadius: 999 },
  plate: { backgroundColor: PAPER, borderWidth: 7, borderColor: BRASS, borderRadius: 6, padding: 12, gap: 12, boxShadow: '0 3px 8px rgba(0,0,0,0.35)' },
  center: { textAlign: 'center' },
  levers: { flexDirection: 'row' },
  tongue: { flex: 1, alignItems: 'center', minHeight: 118 },
  lever: { width: 56, height: 84 },
  follow: { alignSelf: 'center', minHeight: 44, paddingHorizontal: 18, justifyContent: 'center', borderRadius: 22, borderWidth: 2, borderColor: INK },
  filled: { backgroundColor: INK, borderColor: INK },
  year: { flexDirection: 'row' },
  season: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 8, gap: 2 },
  line: { alignSelf: 'stretch', marginVertical: 4 },
  pick: { flexDirection: 'row', gap: 8 },
  answer: { flex: 1, minHeight: 48, justifyContent: 'center', borderRadius: 12, borderWidth: 2, borderColor: INK, paddingHorizontal: 8 },
  number: { alignSelf: 'center', width: 180, minHeight: 52, textAlign: 'center', fontFamily: 'FamiljenGrotesk_700Bold', fontSize: 30, color: INK, borderBottomWidth: 2, borderBottomColor: BRASS },
  spend: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  round: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: '#D9AE6A', borderWidth: 2, borderColor: '#8D6730' },
  foot: { maxWidth: 480, alignSelf: 'center' },
});
