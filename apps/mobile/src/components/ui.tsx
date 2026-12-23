import Ionicons from '@expo/vector-icons/Ionicons';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import {
  type ScrollViewInstance,
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { Appear, haptic, PressableScale, SPRING } from './motion';
import { PullIndicator, usePullToRefresh } from './motion-kit';
import { MAX_WIDTH, R, S, useTheme, type Palette, font } from './theme';
import { useI18n } from '@/lib/i18n';

export type IconName = ComponentProps<typeof Ionicons>['name'];

/** Lets content inside a Screen jump back to the top, e.g. when a list changes page. */
const ScrollTopContext = createContext<() => void>(() => undefined);
export const useScrollToTop = () => useContext(ScrollTopContext);

export function Screen({
  children,
  scroll = true,
  padded = true,
  edges = ['top'],
  onRefresh,
}: {
  children: ReactNode;
  scroll?: boolean;
  padded?: boolean;
  edges?: ('top' | 'bottom')[];
  /** Pull down to refresh (touch). Resolve the promise when fresh data is in. */
  onRefresh?: () => Promise<unknown> | unknown;
}) {
  const { C } = useTheme();
  const styles = makeStyles(C);
  const ref = useRef<ScrollViewInstance>(null);
  const pull = usePullToRefresh(onRefresh);
  const toTop = useCallback(() => ref.current?.scrollTo({ y: 0, animated: true }), []);
  const inner = <View style={[styles.inner, padded && styles.padded]}>{children}</View>;
  return (
    <SafeAreaView style={styles.screen} edges={edges}>
      <ScrollTopContext.Provider value={toTop}>
        {scroll ? (
          <View style={{ flex: 1 }} {...pull.handlers}>
            {pull.enabled && <PullIndicator style={pull.indicatorStyle} refreshing={pull.refreshing} color={C.leaf} />}
            <ScrollView
              ref={ref}
              contentContainerStyle={styles.scroll}
              keyboardShouldPersistTaps="handled"
              scrollEventThrottle={16}
              onScroll={(e) => pull.onScroll(e.nativeEvent.contentOffset.y)}
              // The custom pull replaces the platform's own overscroll at the top.
              bounces={!pull.enabled}
              overScrollMode={pull.enabled ? 'never' : 'auto'}
            >
              <Animated.View style={[{ width: '100%', alignItems: 'center', flexGrow: 1 }, pull.contentStyle]}>{inner}</Animated.View>
            </ScrollView>
          </View>
        ) : (
          inner
        )}
      </ScrollTopContext.Provider>
    </SafeAreaView>
  );
}

/** Splits a list into pages. Resets to page 1 when the list itself changes. */
export function usePaged<T>(items: T[] | undefined, size = 8) {
  const [page, setPage] = useState(1);
  const list = items ?? [];
  const pageCount = Math.max(1, Math.ceil(list.length / size));
  const key = list.length;
  useEffect(() => setPage(1), [key]);
  const current = Math.min(page, pageCount);
  const pageItems = useMemo(() => list.slice((current - 1) * size, current * size), [list, current, size]);
  return { page: current, pageCount, pageItems, setPage, total: list.length };
}

/**
 * Previous / Next with "Page 2 of 5" between. Moving to another page fades the
 * new items in and scrolls back to the top of the screen.
 */
export function Pager({ page, pageCount, onChange }: { page: number; pageCount: number; onChange: (page: number) => void }) {
  const { C, T } = useTheme();
  const { t } = useI18n();
  const toTop = useScrollToTop();
  if (pageCount <= 1) return null;
  const go = (p: number) => {
    haptic.select();
    onChange(p);
    toTop();
  };
  const btn = (dir: 'prev' | 'next') => {
    const disabled = dir === 'prev' ? page <= 1 : page >= pageCount;
    return (
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={dir === 'prev' ? t('common.previous') : t('common.next')}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={() => go(dir === 'prev' ? page - 1 : page + 1)}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 4,
          minHeight: 44,
          paddingHorizontal: S.md,
          borderRadius: R.pill,
          borderWidth: 1,
          borderColor: C.line,
          backgroundColor: C.white,
          opacity: disabled ? 0.4 : 1,
        }}
      >
        {dir === 'prev' && <Ionicons name="chevron-back" size={18} color={C.ink} />}
        <Text style={[T.small, font('600'), { color: C.ink }]}>{dir === 'prev' ? t('common.previous') : t('common.next')}</Text>
        {dir === 'next' && <Ionicons name="chevron-forward" size={18} color={C.ink} />}
      </PressableScale>
    );
  };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: S.sm }}>
      {btn('prev')}
      <Text style={[T.small, { color: C.inkSoft }]} accessibilityLiveRegion="polite">
        {t('common.pageOf', { page, count: pageCount })}
      </Text>
      {btn('next')}
    </View>
  );
}

/** A page of items that fades in each time the page changes. */
export function PagedList<T>({ items, size = 8, render, keyOf }: { items: T[]; size?: number; render: (item: T) => ReactNode; keyOf: (item: T) => string }) {
  const p = usePaged(items, size);
  return (
    <>
      <Appear key={p.page} kind="fade" style={{ gap: S.lg }}>
        {p.pageItems.map((it) => (
          <View key={keyOf(it)}>{render(it)}</View>
        ))}
      </Appear>
      <Pager page={p.page} pageCount={p.pageCount} onChange={p.setPage} />
    </>
  );
}

export function H({
  children,
  level = 'title',
  style,
}: {
  children: ReactNode;
  level?: keyof ReturnType<typeof useTheme>['T'];
  style?: StyleProp<TextStyle>;
}) {
  const { T } = useTheme();
  return (
    <Text
      style={[T[level], style]}
      accessibilityRole={level === 'display' || level === 'title' ? 'header' : undefined}
    >
      {children}
    </Text>
  );
}

export function P({
  children,
  style,
  muted,
}: {
  children: ReactNode;
  style?: StyleProp<TextStyle>;
  muted?: boolean;
}) {
  const { C, T } = useTheme();
  return <Text style={[T.body, muted && { color: C.inkSoft }, style]}>{children}</Text>;
}

export function Small({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  const { T } = useTheme();
  return <Text style={[T.small, style]}>{children}</Text>;
}

export function Card({
  children,
  style,
  onPress,
  tone = 'white',
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  tone?: 'white' | 'leaf' | 'maize' | 'zambezi' | 'danger';
}) {
  const { C } = useTheme();
  const styles = makeStyles(C);
  const bg = {
    white: C.white,
    leaf: C.leafSoft,
    maize: C.maizeSoft,
    zambezi: C.zambeziSoft,
    danger: C.dangerSoft,
  }[tone];
  const content = <View style={[styles.card, { backgroundColor: bg }, style]}>{children}</View>;
  if (!onPress) return content;
  return (
    <PressableScale onPress={onPress} accessibilityRole="button" scaleTo={0.98}>
      {content}
    </PressableScale>
  );
}

export function Button({
  title,
  onPress,
  variant = 'primary',
  icon,
  loading,
  disabled,
  style,
}: {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { C } = useTheme();
  const styles = makeStyles(C);
  const v = {
    primary: { bg: C.leaf, fg: C.onLeaf, border: C.leaf, hover: C.leafDark },
    secondary: { bg: C.white, fg: C.leaf, border: C.leaf, hover: C.leafSoft },
    ghost: { bg: 'transparent', fg: C.leaf, border: 'transparent', hover: C.leafSoft },
    danger: { bg: C.white, fg: C.danger, border: C.danger, hover: C.dangerSoft },
  }[variant];
  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      style={[styles.button, { backgroundColor: v.bg, borderColor: v.border, opacity: disabled ? 0.45 : 1 }, style]}
      hoverStyle={{ backgroundColor: v.hover, borderColor: variant === 'primary' ? v.hover : v.border }}
    >
      {loading ? (
        <ActivityIndicator color={v.fg} />
      ) : (
        <>
          {icon && <Ionicons name={icon} size={20} color={v.fg} />}
          <Text style={[styles.buttonText, { color: v.fg }]}>{title}</Text>
        </>
      )}
    </PressableScale>
  );
}

export function Chip({ label, selected, onPress }: { label: string; selected?: boolean; onPress: () => void }) {
  const { C } = useTheme();
  const styles = makeStyles(C);
  return (
    <PressableScale
      onPress={() => {
        haptic.select();
        onPress();
      }}
      scaleTo={0.95}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={[styles.chip, selected && { backgroundColor: C.leaf, borderColor: C.leaf }]}
      hoverStyle={selected ? undefined : { borderColor: C.leaf }}
    >
      <Text style={[styles.chipText, selected && { color: C.onLeaf }]}>{label}</Text>
    </PressableScale>
  );
}

export function Tag({
  label,
  tone = 'leaf',
  icon,
}: {
  label: string;
  tone?: 'leaf' | 'maize' | 'zambezi' | 'danger' | 'muted';
  icon?: IconName;
}) {
  const { C } = useTheme();
  const styles = makeStyles(C);
  const map = {
    leaf: [C.leafSoft, C.leafDark],
    maize: [C.maizeSoft, C.warning],
    zambezi: [C.zambeziSoft, C.zambezi],
    danger: [C.dangerSoft, C.danger],
    muted: [C.pill, C.inkSoft],
  }[tone];
  return (
    <View style={[styles.tag, { backgroundColor: map[0] }]}>
      {icon && <Ionicons name={icon} size={13} color={map[1]} />}
      <Text style={[styles.tagText, { color: map[1] }]}>{label}</Text>
    </View>
  );
}

export function Field(props: TextInputProps & { label: string; error?: string }) {
  const { C, T } = useTheme();
  const styles = makeStyles(C);
  const { label, error, style, onFocus, onBlur, ...rest } = props;
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: S.xs }}>
      <Text style={[T.small, { color: C.ink, ...font('600') }]}>{label}</Text>
      <TextInput
        placeholderTextColor={C.muted}
        style={[styles.input, focused && { borderColor: C.leaf }, error ? { borderColor: C.danger } : null, style]}
        accessibilityLabel={label}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        {...rest}
      />
      {error ? <Text style={[T.small, { color: C.danger }]}>{error}</Text> : null}
    </View>
  );
}

export function Loading() {
  const { C } = useTheme();
  const styles = makeStyles(C);
  const { t } = useI18n();
  return (
    <View style={styles.center}>
      <ActivityIndicator color={C.leaf} size="large" />
      <Small>{t('common.loading')}</Small>
    </View>
  );
}

export function ErrorView({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const { C } = useTheme();
  const styles = makeStyles(C);
  const { t } = useI18n();
  return (
    <View style={styles.center}>
      <Ionicons name="cloud-offline-outline" size={36} color={C.muted} />
      <P muted style={{ textAlign: 'center' }}>
        {message}
      </P>
      {onRetry && <Button title={t('common.retry')} onPress={onRetry} variant="secondary" />}
    </View>
  );
}

export function Empty({ icon, message }: { icon: IconName; message: string }) {
  const { C } = useTheme();
  const styles = makeStyles(C);
  return (
    <View style={[styles.center, { paddingVertical: S.xxl }]}>
      <Ionicons name={icon} size={36} color={C.muted} />
      <P muted style={{ textAlign: 'center' }}>
        {message}
      </P>
    </View>
  );
}

/** Tells the user when they are reading English because their language isn't verified yet. */
export function FallbackNotice({ fallback }: { fallback?: boolean }) {
  const { C, T } = useTheme();
  const styles = makeStyles(C);
  const { t, lang, languageName } = useI18n();
  if (!fallback || lang === 'en') return null;
  return (
    <View style={styles.notice}>
      <Ionicons name="language-outline" size={16} color={C.zambezi} />
      <Text style={[T.small, { color: C.zambezi, flex: 1 }]}>
        {t('common.fallbackNotice', { language: languageName(lang) })}
      </Text>
    </View>
  );
}

export function Disclaimer({ text }: { text: string }) {
  const { C, T } = useTheme();
  const styles = makeStyles(C);
  return (
    <View style={styles.disclaimer}>
      <Ionicons name="information-circle-outline" size={18} color={C.inkSoft} />
      <Text style={[T.small, { flex: 1 }]}>{text}</Text>
    </View>
  );
}

export function Row({
  children,
  style,
  gap = S.sm,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  gap?: number;
}) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]}>{children}</View>;
}

export function Stat({ value, label }: { value: string; label: string }) {
  const { C, T } = useTheme();
  return (
    <View>
      <Text style={[T.title, { color: C.leaf }]}>{value}</Text>
      <Small>{label}</Small>
    </View>
  );
}

/**
 * Two-to-four way switch with a thumb that slides to the chosen segment.
 * The thumb is a spring, so tapping back and forth quickly redirects it
 * smoothly from wherever it is instead of restarting.
 */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  disabled,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  disabled?: boolean;
}) {
  const { C, T: type } = useTheme();
  const [width, setWidth] = useState(0);
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  const segment = width ? (width - 8) / options.length : 0;
  const x = useSharedValue(index * segment);
  const first = useSharedValue(true);
  useEffect(() => {
    if (!segment) return;
    // Jump into place on first layout, spring afterwards.
    x.value = first.value ? index * segment : withSpring(index * segment, SPRING.move);
    first.value = false;
  }, [index, segment, x, first]);
  const thumb = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <View
      accessibilityRole="tablist"
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={{ flexDirection: 'row', padding: 4, borderRadius: R.pill, backgroundColor: C.leafSoft }}
    >
      {segment > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[
            {
              position: 'absolute',
              top: 4,
              bottom: 4,
              left: 4,
              width: segment,
              borderRadius: R.pill,
              backgroundColor: C.leaf,
              boxShadow: '0px 1px 3px rgba(0,0,0,0.12)',
            },
            thumb,
          ]}
        />
      )}
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <PressableScale
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected, disabled }}
            disabled={disabled}
            scaleTo={0.96}
            onPress={() => {
              if (selected) return;
              haptic.select();
              onChange(o.value);
            }}
            style={{ flex: 1, borderRadius: R.pill, alignItems: 'center', paddingVertical: 12 }}
          >
            <Text style={[type.heading, { color: selected ? C.onLeaf : C.ink }]}>{o.label}</Text>
          </PressableScale>
        );
      })}
    </View>
  );
}

const buildStyles = (C: Palette) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: C.paper },
    scroll: { flexGrow: 1, alignItems: 'center' },
    inner: { width: '100%', maxWidth: MAX_WIDTH, gap: S.lg, flexGrow: 1 },
    padded: { padding: 22, paddingBottom: S.xxl },
    card: {
      borderRadius: R.md,
      padding: S.lg,
      gap: S.sm,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: C.line,
    },
    button: {
      minHeight: 50,
      borderRadius: R.pill,
      paddingHorizontal: S.lg,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: S.sm,
      borderWidth: 1.5,
    },
    buttonText: { flexShrink: 1, textAlign: 'center', fontSize: 16, ...font('700') },
    chip: {
      paddingHorizontal: S.md,
      paddingVertical: S.sm,
      borderRadius: R.pill,
      borderWidth: 1,
      borderColor: C.line,
      backgroundColor: C.white,
    },
    chipText: { fontSize: 14, ...font('600'), color: C.ink },
    tag: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: S.sm,
      paddingVertical: 3,
      borderRadius: R.sm,
      alignSelf: 'flex-start',
    },
    tagText: { fontSize: 12, ...font('700') },
    input: {
      minHeight: 50,
      borderWidth: 1.5,
      borderColor: C.line,
      borderRadius: R.md,
      paddingHorizontal: S.md,
      fontSize: 16,
      backgroundColor: C.white,
      color: C.ink,
    },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: S.md, padding: S.xl },
    notice: {
      flexDirection: 'row',
      gap: S.sm,
      alignItems: 'center',
      backgroundColor: C.zambeziSoft,
      padding: S.md,
      borderRadius: R.sm,
    },
    disclaimer: { flexDirection: 'row', gap: S.sm, padding: S.md, borderRadius: R.sm, backgroundColor: C.pill },
  });

// A shared sheet per stable palette avoids allocating every style for each text row.
const sheets = new WeakMap<Palette, ReturnType<typeof buildStyles>>();
function makeStyles(colors: Palette) {
  const sheet = sheets.get(colors) ?? buildStyles(colors);
  sheets.set(colors, sheet);
  return sheet;
}
