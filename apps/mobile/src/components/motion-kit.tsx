import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  PanResponder,
  Platform,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Ionicons from '@expo/vector-icons/Ionicons';
import { haptic, SPRING } from './motion';

/* ───────────────────────── 03 Rolling number ─────────────────────────
 * Each digit is a column of 0–9 that rolls up into place. Digits start
 * 100 ms apart, left to right. Other characters (%, commas) sit still.
 */
const ROLL_MS = 600;
const ROLL_STAGGER = 100;

function Digit({ digit, index, height, style }: { digit: number; index: number; height: number; style: StyleProp<TextStyle> }) {
  const reduce = useReducedMotion();
  // Zero rolls a full turn to the trailing 0, so every digit visibly rolls in.
  const slot = digit === 0 ? 10 : digit;
  const y = useSharedValue(reduce ? -slot * height : 0);
  useEffect(() => {
    const to = -slot * height;
    y.value = reduce ? to : withDelay(index * ROLL_STAGGER, withTiming(to, { duration: ROLL_MS, easing: Easing.out(Easing.cubic) }));
  }, [slot, height, index, reduce, y]);
  const col = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return (
    <View style={{ height, overflow: 'hidden' }}>
      <Animated.View style={col}>
        {Array.from({ length: 11 }, (_, n) => (
          <Text key={n} style={[style, { height, lineHeight: height }]}>
            {n % 10}
          </Text>
        ))}
      </Animated.View>
    </View>
  );
}

export function RollingNumber({
  value,
  suffix = '',
  style,
  lineHeight,
}: {
  value: number;
  suffix?: string;
  style: StyleProp<TextStyle>;
  /** Height of one digit. Defaults to the style's lineHeight, or fontSize × 1.15. */
  lineHeight?: number;
}) {
  const flat = (Array.isArray(style) ? Object.assign({}, ...style.flat(Infinity as 1)) : style ?? {}) as TextStyle;
  const height = lineHeight ?? flat.lineHeight ?? Math.round((flat.fontSize ?? 16) * 1.15);
  const text = `${Math.round(value)}`;
  let digitIndex = 0;
  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={`${text}${suffix}`}
      style={{ flexDirection: 'row', alignItems: 'flex-end' }}
    >
      <View style={{ flexDirection: 'row' }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        {text.split('').map((ch, i) =>
          /\d/.test(ch) ? (
            <Digit key={`${i}-${text.length}`} digit={Number(ch)} index={digitIndex++} height={height} style={style} />
          ) : (
            <Text key={i} style={[style, { height, lineHeight: height }]}>
              {ch}
            </Text>
          ),
        )}
        {suffix ? <Text style={[style, { height, lineHeight: height }]}>{suffix}</Text> : null}
      </View>
    </View>
  );
}

/* ───────────────────────── 06 Success tick ─────────────────────────
 * The circle arrives first, then the tick draws: short stroke, then the
 * long one. 470 ms in all.
 */
const CIRCLE_MS = 220;
const SHORT_MS = 90;
const LONG_MS = 160;

export function SuccessTick({ size = 56, color, onColor = '#FFFFFF', label }: { size?: number; color: string; onColor?: string; label?: string }) {
  const reduce = useReducedMotion();
  const circle = useSharedValue(reduce ? 1 : 0);
  const a = useSharedValue(reduce ? 1 : 0);
  const b = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    if (reduce) return;
    circle.value = withTiming(1, { duration: CIRCLE_MS, easing: Easing.out(Easing.cubic) });
    a.value = withDelay(CIRCLE_MS, withTiming(1, { duration: SHORT_MS, easing: Easing.linear }));
    b.value = withDelay(CIRCLE_MS + SHORT_MS, withTiming(1, { duration: LONG_MS, easing: Easing.out(Easing.quad) }));
  }, [a, b, circle, reduce]);

  const t = Math.max(3, Math.round(size * 0.09));
  // Tick geometry as fractions of the circle.
  const p1 = { x: 0.28 * size, y: 0.52 * size };
  const p2 = { x: 0.44 * size, y: 0.68 * size };
  const p3 = { x: 0.74 * size, y: 0.36 * size };
  const len1 = Math.hypot(p2.x - p1.x, p2.y - p1.y);
  const len2 = Math.hypot(p3.x - p2.x, p3.y - p2.y);
  const ang1 = Math.atan2(p2.y - p1.y, p2.x - p1.x);
  const ang2 = Math.atan2(p3.y - p2.y, p3.x - p2.x);

  const disc = useAnimatedStyle(() => ({ opacity: circle.value, transform: [{ scale: 0.6 + 0.4 * circle.value }] }));
  const leg1 = useAnimatedStyle(() => ({ width: t + (len1 * a.value), opacity: a.value > 0 ? 1 : 0 }));
  const leg2 = useAnimatedStyle(() => ({ width: t + (len2 + t / 2) * b.value, opacity: b.value > 0 ? 1 : 0 }));
  const bar = (p: { x: number; y: number }, ang: number): ViewStyle => ({
    position: 'absolute',
    left: p.x - t / 2,
    top: p.y - t / 2,
    height: t,
    borderRadius: t / 2,
    backgroundColor: onColor,
    transformOrigin: `${t / 2}px ${t / 2}px`,
    transform: [{ rotate: `${ang}rad` }],
  });
  return (
    <View accessible={!!label} accessibilityLabel={label} accessibilityRole={label ? 'image' : undefined} style={{ width: size, height: size }}>
      <Animated.View style={[{ width: size, height: size, borderRadius: size / 2, backgroundColor: color }, disc]} />
      <Animated.View style={[bar(p1, ang1), leg1]} />
      <Animated.View style={[bar(p2, ang2), leg2]} />
    </View>
  );
}

/* ───────────────────────── 05 Card expand ─────────────────────────
 * Height opens with an ease-out curve, fast first and then slow, over 350 ms.
 */
export const EXPAND_MS = 350;
const EXPAND_EASE = Easing.out(Easing.cubic);

export function Expandable({ open, children, style }: { open: boolean; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const reduce = useReducedMotion();
  const [measured, setMeasured] = useState(0);
  const h = useSharedValue(0);
  const o = useSharedValue(open ? 1 : 0);
  // Only a card that is already open when it first appears skips the animation.
  const skipFirst = useRef(open);
  useEffect(() => {
    if (!measured) return;
    const target = open ? measured : 0;
    if (skipFirst.current || reduce) {
      h.value = target;
      o.value = open ? 1 : 0;
      skipFirst.current = false;
      return;
    }
    h.value = withTiming(target, { duration: EXPAND_MS, easing: EXPAND_EASE });
    o.value = withTiming(open ? 1 : 0, { duration: open ? EXPAND_MS : 180, easing: EXPAND_EASE });
  }, [open, measured, reduce, h, o]);
  const animated = useAnimatedStyle(() => ({ height: h.value, opacity: o.value }));
  return (
    <Animated.View style={[{ overflow: 'hidden' }, measured ? animated : open ? null : { height: 0, opacity: 0 }]} aria-hidden={!open}>
      <View
        style={[{ position: measured ? 'relative' : 'absolute', left: 0, right: 0 }, style]}
        onLayout={(e) => {
          const next = Math.ceil(e.nativeEvent.layout.height);
          if (next && Math.abs(next - measured) > 1) setMeasured(next);
        }}
      >
        {children}
      </View>
    </Animated.View>
  );
}

/* ───────────────────────── 02 Pull to refresh ─────────────────────────
 * The finger moves 100%; the list follows at 35%. Pull far enough and
 * release to refresh. Touch only: a mouse drag does nothing.
 */
export const PULL_RATIO = 0.35;
const PULL_HOLD = 56; // where the list rests while refreshing
const PULL_TRIGGER = 64; // list travel needed (≈ 183 px of finger)

export function usePullToRefresh(onRefresh?: () => Promise<unknown> | unknown) {
  const reduce = useReducedMotion();
  const pull = useSharedValue(0);
  const scrollY = useRef(0);
  // Where the finger first touched, so the list follows exactly 35% of the whole pull.
  const touchStartY = useRef<number | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const armed = useRef(false);

  const finish = () => {
    setRefreshing(false);
    pull.value = withSpring(0, SPRING.ui);
  };
  const start = async () => {
    setRefreshing(true);
    haptic.tap();
    pull.value = withSpring(PULL_HOLD, SPRING.ui);
    try {
      await onRefresh?.();
    } finally {
      finish();
    }
  };

  const responder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponderCapture: (e, g) => {
        if (!onRefreshRef.current || refreshingRef.current) return false;
        // Touch only (a mouse on the web has no touches).
        if (Platform.OS === 'web' && !(e.nativeEvent as unknown as { touches?: unknown[] }).touches?.length) return false;
        return scrollY.current <= 0 && g.dy > 8 && Math.abs(g.dy) > Math.abs(g.dx) * 1.5;
      },
      onPanResponderGrant: () => {
        armed.current = false;
      },
      onPanResponderMove: (e, g) => {
        const fromStart = touchStartY.current == null ? g.dy : e.nativeEvent.pageY - touchStartY.current;
        const travel = Math.max(0, fromStart) * PULL_RATIO;
        pull.value = travel;
        const nowArmed = travel >= PULL_TRIGGER;
        if (nowArmed !== armed.current) {
          armed.current = nowArmed;
          if (nowArmed) haptic.select();
        }
      },
      onPanResponderRelease: () => {
        if (armed.current) void startRef.current();
        else pull.value = withSpring(0, SPRING.ui);
      },
      onPanResponderTerminate: () => {
        pull.value = withSpring(0, SPRING.ui);
      },
    }),
  ).current;

  // The responder is created once; read the latest values through refs.
  const onRefreshRef = useRef(onRefresh);
  const refreshingRef = useRef(refreshing);
  const startRef = useRef(start);
  onRefreshRef.current = onRefresh;
  refreshingRef.current = refreshing;
  startRef.current = start;

  const content = useAnimatedStyle(() => ({ transform: [{ translateY: pull.value }] }));
  const indicator = useAnimatedStyle(() => ({
    opacity: Math.min(1, pull.value / PULL_TRIGGER),
    transform: [{ translateY: pull.value / 2 - 20 }, { rotate: reduce ? '0deg' : `${Math.min(1, pull.value / PULL_TRIGGER) * 180}deg` }],
  }));

  return {
    enabled: !!onRefresh,
    refreshing,
    handlers: onRefresh
      ? {
          ...responder.panHandlers,
          onTouchStart: (e: { nativeEvent: { pageY: number } }) => {
            touchStartY.current = e.nativeEvent.pageY;
          },
          onTouchEnd: () => {
            touchStartY.current = null;
          },
        }
      : {},
    onScroll: (y: number) => {
      scrollY.current = y;
    },
    contentStyle: content,
    indicatorStyle: indicator,
  };
}

export function PullIndicator({ style, refreshing, color }: { style: ReturnType<typeof useAnimatedStyle>; refreshing: boolean; color: string }) {
  return (
    <Animated.View
      pointerEvents="none"
      style={[{ position: 'absolute', top: 0, left: 0, right: 0, alignItems: 'center', height: 40, justifyContent: 'center', zIndex: 1 }, style]}
    >
      {refreshing ? <ActivityIndicator color={color} /> : <Ionicons name="arrow-down" size={22} color={color} />}
    </Animated.View>
  );
}
