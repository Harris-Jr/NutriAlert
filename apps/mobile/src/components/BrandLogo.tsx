import { Image } from 'expo-image';
import type { StyleProp, ViewStyle } from 'react-native';
import { View } from 'react-native';
import { useTheme } from './theme';

/**
 * NutriAlert Zambia logo, from the supplied brand PNGs (transparent, static imports).
 *
 * Variants:
 *  - full:       emblem + wordmark + both slogans. Use at 400 px wide or larger.
 *  - horizontal: compact navbar mark (aim for 125–170 px wide).
 *  - stacked:    centred launch / welcome lockup.
 *  - symbol:     emblem only. Used automatically below 100 px instead of squeezing lettering.
 *
 * The light/dark artwork follows the current theme unless `on` forces a surface
 * ('navy' always uses the dark artwork). The artwork is never tinted.
 *
 * Accessibility: one accessible name "NutriAlert Zambia" per meaningful logo.
 * Pass `decorative` when the name is already said nearby (it is then hidden).
 */
const ART = {
  full: {
    light: require('../../assets/brand/full-light.png'),
    dark: require('../../assets/brand/full-dark.png'),
    ratio: 2688 / 1176,
  },
  horizontal: {
    light: require('../../assets/brand/horizontal-light.png'),
    dark: require('../../assets/brand/horizontal-dark.png'),
    ratio: 1504 / 512,
  },
  stacked: {
    light: require('../../assets/brand/stacked-light.png'),
    dark: require('../../assets/brand/stacked-dark.png'),
    ratio: 1720 / 1680,
  },
  symbol: {
    light: require('../../assets/brand/symbol.png'),
    dark: require('../../assets/brand/symbol.png'),
    ratio: 1,
  },
  symbolSmall: {
    light: require('../../assets/brand/symbol-small.png'),
    dark: require('../../assets/brand/symbol-small.png'),
    ratio: 1,
  },
} as const;

export type LogoVariant = 'full' | 'horizontal' | 'stacked' | 'symbol';

export function BrandLogo({
  variant = 'horizontal',
  width,
  on,
  decorative = false,
  style,
}: {
  variant?: LogoVariant;
  /** Rendered width in px; height follows the artwork's intrinsic ratio so layout never jumps. */
  width: number;
  /** Force the artwork for a surface. Defaults to the current theme. */
  on?: 'light' | 'dark' | 'navy';
  decorative?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { dark } = useTheme();
  // Below 100 px the lettering becomes illegible: switch to the emblem.
  const v = variant !== 'symbol' && width < 100 ? 'symbol' : variant;
  // At icon sizes use the simplified plate.
  const key = v === 'symbol' && width <= 40 ? 'symbolSmall' : v;
  const art = ART[key];
  const surfaceDark = on ? on !== 'light' : dark;
  const height = Math.round(width / art.ratio);
  return (
    <View
      style={[{ width, height }, style]}
      accessible={!decorative}
      accessibilityRole={decorative ? undefined : 'image'}
      accessibilityLabel={decorative ? undefined : 'NutriAlert Zambia'}
      importantForAccessibility={decorative ? 'no-hide-descendants' : 'yes'}
      aria-hidden={decorative || undefined}
    >
      <Image
        source={surfaceDark ? art.dark : art.light}
        contentFit="contain"
        style={{ width, height }}
        accessible={false}
        alt=""
        transition={0}
        cachePolicy="memory-disk"
      />
    </View>
  );
}
