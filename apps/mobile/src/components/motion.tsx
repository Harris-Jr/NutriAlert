import * as Haptics from 'expo-haptics';
import { useEffect, useState, type ReactNode } from 'react';
import { Platform, Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

/**
 * Motion system.
 *
 * Springs are described the way Apple does: a damping ratio (1 = no overshoot)
 * and a response (how quickly it settles). Reanimated's `duration` is the
 * perceptual response in ms. Everything that can be touched uses a spring, so
 * it can be interrupted and reversed from wherever it is on screen.
 */
export const SPRING = {
  /** Default for UI state changes: critically damped, no bounce. */
  ui: { dampingRatio: 1, duration: 350 },
  /** Press release: springs back past rest a touch, then settles. */
  release: { dampingRatio: 0.62, duration: 380 },
  /** Things that slide to a new position (segment thumb, tab pill). */
  move: { dampingRatio: 1, duration: 400 },
} as const;

/** Strong ease-out: starts fast so the UI feels like it heard you. */
export const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);

/**
 * Entrances are driven by a plain animated value rather than layout-animation
 * keyframes: they stay in normal layout on every platform (web included) and
 * keep the exact easing curve.
 *
 * - `rise`: short 8px rise + fade, for content that appears (a result, an error).
 * - `fade`: opacity only, for frequent swaps (next question, mode copy).
 *
 * Re-mount it (change its `key`) to play again. Reduce Motion: appears instantly.
 */
export function Appear({
  children,
  kind = 'rise',
  style,
}: {
  children: ReactNode;
  kind?: 'rise' | 'fade';
  style?: StyleProp<ViewStyle>;
}) {
  const reduce = useReducedMotion();
  const p = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    if (!reduce) p.value = withTiming(1, { duration: kind === 'fade' ? 180 : 240, easing: EASE_OUT });
  }, [p, reduce, kind]);
  const animated = useAnimatedStyle(() => ({
    opacity: p.value,
    transform: kind === 'rise' ? [{ translateY: (1 - p.value) * 8 }] : [],
  }));
  return <Animated.View style={[style, animated]}>{children}</Animated.View>;
}

/**
 * Haptics only at meaningful moments (a commit, a result, a selection),
 * fired on the same frame as the visual change. No-ops on the web.
 */
export const haptic = {
  select: () => {
    if (Platform.OS !== 'web') void Haptics.selectionAsync().catch(() => {});
  },
  tap: () => {
    if (Platform.OS !== 'web') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  },
  success: () => {
    if (Platform.OS !== 'web') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  },
  warning: () => {
    if (Platform.OS !== 'web') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
  },
};

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type PressableScaleProps = Omit<PressableProps, 'style' | 'children'> & {
  children: ReactNode | ((state: { hovered: boolean }) => ReactNode);
  style?: StyleProp<ViewStyle>;
  /** Extra style while a mouse hovers (web). Touch never triggers it. */
  hoverStyle?: StyleProp<ViewStyle>;
  /** How far it sinks when pressed. Buttons sink to 95%; large cards can use 0.98. */
  scaleTo?: number;
};

/**
 * Every pressable surface: responds on press-down (not on release), sinks a
 * little, and springs back from wherever it is if the press is released or
 * cancelled. With Reduce Motion on, it dims instead of moving.
 */
export function PressableScale({
  children,
  style,
  hoverStyle,
  scaleTo = 0.95,
  onPressIn,
  onPressOut,
  onHoverIn,
  onHoverOut,
  disabled,
  ...rest
}: PressableScaleProps) {
  const reduce = useReducedMotion();
  const pressed = useSharedValue(0);
  const [hovered, setHovered] = useState(false);

  const animated = useAnimatedStyle(() => {
    const p = pressed.value;
    return reduce
      ? { opacity: 1 - p * 0.3 }
      : { transform: [{ scale: 1 - p * (1 - scaleTo) }] };
  });

  return (
    <AnimatedPressable
      {...rest}
      disabled={disabled}
      onPressIn={(e) => {
        pressed.value = withTiming(1, { duration: 110, easing: EASE_OUT });
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        pressed.value = withSpring(0, SPRING.release);
        onPressOut?.(e);
      }}
      onHoverIn={(e) => {
        setHovered(true);
        onHoverIn?.(e);
      }}
      onHoverOut={(e) => {
        setHovered(false);
        onHoverOut?.(e);
      }}
      style={[style, hovered && !disabled ? hoverStyle : null, animated]}
    >
      {typeof children === 'function' ? children({ hovered }) : children}
    </AnimatedPressable>
  );
}
