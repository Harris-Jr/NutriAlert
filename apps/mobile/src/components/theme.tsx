import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

/*
 * Brand palette (NutriAlert-Brand/palette.json) mapped onto the app's semantic tokens.
 * Token names are kept so every screen picks the brand up without code changes:
 *   leaf      → primary            onLeaf → onPrimary
 *   leafSoft  → soft (mint)        paper  → background     white → surface
 *   ink       → text               inkSoft → mutedText     line  → border
 *   maize     → gold (decorative only: progress, accents)   warning → goldText
 * zambezi (links / official notices) and danger stay semantic, tuned to sit with the palette.
 */
const light = {
  leaf: '#0B5147',
  leafDark: '#083E36',
  leafSoft: '#E9F6EF',
  maize: '#D9BD78',
  maizeSoft: '#FBF4E3',
  warning: '#805C16',
  zambezi: '#1D5A8C',
  zambeziSoft: '#EAF2FA',
  danger: '#B42318',
  dangerSoft: '#FEF0EE',
  ink: '#101828',
  inkSoft: '#526071',
  muted: '#5D6A7B',
  line: '#E4EBE8',
  paper: '#F7FAF8',
  white: '#FFFFFF',
  onLeaf: '#FFFFFF',
  pill: '#E9F6EF',
  navy: '#09152B',
  gold: '#D9BD78',
  goldText: '#805C16',
};
export type Palette = typeof light;
const night: Palette = {
  leaf: '#65D6B5',
  leafDark: '#8FE3CA',
  leafSoft: '#153B38',
  maize: '#E5CD91',
  maizeSoft: '#2E2A1E',
  warning: '#E5CD91',
  zambezi: '#8CC4F2',
  zambeziSoft: '#13304A',
  danger: '#FF8A80',
  dangerSoft: '#3D1F27',
  ink: '#F5F7FA',
  inkSoft: '#A0AEC0',
  muted: '#93A1B5',
  line: '#23334B',
  paper: '#09152B',
  white: '#111F36',
  onLeaf: '#09152B',
  pill: '#153B38',
  navy: '#09152B',
  gold: '#E5CD91',
  goldText: '#E5CD91',
};
/**
 * Two bundled typefaces: a serif (Source Serif 4)
 * for headlines and reading text, and Inter for interface text. Both ship with
 * the app (SIL Open Font License), so native and web look the same and nothing
 * is fetched at runtime. React Native needs one family name per weight, so
 * weights are chosen through font() rather than fontWeight.
 */
export const FONT_FILES = {
  Inter_400Regular: require('@expo-google-fonts/inter/400Regular/Inter_400Regular.ttf'),
  Inter_500Medium: require('@expo-google-fonts/inter/500Medium/Inter_500Medium.ttf'),
  Inter_600SemiBold: require('@expo-google-fonts/inter/600SemiBold/Inter_600SemiBold.ttf'),
  Inter_700Bold: require('@expo-google-fonts/inter/700Bold/Inter_700Bold.ttf'),
  Inter_800ExtraBold: require('@expo-google-fonts/inter/800ExtraBold/Inter_800ExtraBold.ttf'),
  SourceSerif4_400Regular: require('@expo-google-fonts/source-serif-4/400Regular/SourceSerif4_400Regular.ttf'),
  SourceSerif4_600SemiBold: require('@expo-google-fonts/source-serif-4/600SemiBold/SourceSerif4_600SemiBold.ttf'),
  SourceSerif4_700Bold: require('@expo-google-fonts/source-serif-4/700Bold/SourceSerif4_700Bold.ttf'),
};
type Weight = '400' | '500' | '600' | '700' | '800' | '900';
const SANS: Record<Weight, string> = {
  '400': 'Inter_400Regular',
  '500': 'Inter_500Medium',
  '600': 'Inter_600SemiBold',
  '700': 'Inter_700Bold',
  '800': 'Inter_800ExtraBold',
  '900': 'Inter_800ExtraBold',
};
const SERIF: Record<Weight, string> = {
  '400': 'SourceSerif4_400Regular',
  '500': 'SourceSerif4_400Regular',
  '600': 'SourceSerif4_600SemiBold',
  '700': 'SourceSerif4_700Bold',
  '800': 'SourceSerif4_700Bold',
  '900': 'SourceSerif4_700Bold',
};
const fallback = Platform.select({ web: ', system-ui, -apple-system, "Segoe UI", Roboto, sans-serif', default: '' });
const serifFallback = Platform.select({ web: ', Georgia, "Times New Roman", serif', default: '' });
/** Font family for a weight. Use instead of fontWeight so native picks the right file. */
export function font(weight: Weight = '400', family: 'sans' | 'serif' = 'sans') {
  return family === 'serif'
    ? { fontFamily: SERIF[weight] + serifFallback }
    : { fontFamily: SANS[weight] + fallback };
}
export const S = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const R = { sm: 6, md: 16, lg: 22, pill: 999 } as const;

const typography = (C: Palette) => ({
  // Serif for headlines and long reading text; Inter for everything you tap or scan.
  display: { ...font('600', 'serif'), fontSize: 32, lineHeight: 38, letterSpacing: -0.5, color: C.ink },
  title: { ...font('600', 'serif'), fontSize: 24, lineHeight: 30, letterSpacing: -0.3, color: C.ink },
  heading: { ...font('600'), fontSize: 17, lineHeight: 22, letterSpacing: -0.2, color: C.ink },
  body: { ...font('400'), fontSize: 16, lineHeight: 24, color: C.ink },
  reading: { ...font('400', 'serif'), fontSize: 18, lineHeight: 28, color: C.ink },
  small: { ...font('400'), fontSize: 14, lineHeight: 20, letterSpacing: 0.1, color: C.inkSoft },
  tiny: { ...font('400'), fontSize: 12, lineHeight: 16, letterSpacing: 0.2, color: C.muted },
});

export const MAX_WIDTH = 680;

const themes = { light: { C: light, T: typography(light) }, dark: { C: night, T: typography(night) } };
export type Mode = 'light' | 'dark' | 'system';
const Theme = createContext({
  ...themes.light,
  dark: false,
  mode: 'system' as Mode,
  setMode: (_mode: Mode) => {},
});
export const useTheme = () => useContext(Theme);
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [mode, set] = useState<Mode>('system');
  const [loaded, ready] = useState(false);
  const system = useColorScheme();
  useEffect(() => {
    AsyncStorage.getItem('na.mode')
      .then((m) => {
        if (m === 'light' || m === 'dark') set(m);
      })
      .catch(() => {})
      .finally(() => ready(true));
  }, []);
  const dark = mode === 'system' ? system === 'dark' : mode === 'dark';
  function setMode(m: Mode) {
    set(m);
    void AsyncStorage.setItem('na.mode', m).catch(() => {});
  }
  if (!loaded) return null;
  return (
    <Theme.Provider value={{ ...themes[dark ? 'dark' : 'light'], dark, mode, setMode }}>{children}</Theme.Provider>
  );
}
