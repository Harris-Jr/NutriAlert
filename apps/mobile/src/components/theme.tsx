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
/** Inter for app text when the device has it; otherwise the platform system font. */
const fontFamily = Platform.select({
  web: 'Inter, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  default: undefined,
});
export const S = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const R = { sm: 6, md: 16, lg: 22, pill: 999 } as const;

const typography = (C: Palette) => ({
  // fontFamily is only set on the web; native uses the system font (Inter isn't bundled).
  display: { fontFamily, fontSize: 30, lineHeight: 34, fontWeight: '800' as const, letterSpacing: -0.6, color: C.ink },
  title: { fontFamily, fontSize: 22, lineHeight: 28, fontWeight: '800' as const, letterSpacing: -0.3, color: C.ink },
  heading: { fontFamily, fontSize: 17, lineHeight: 22, fontWeight: '700' as const, letterSpacing: -0.2, color: C.ink },
  body: { fontFamily, fontSize: 16, lineHeight: 24, color: C.ink },
  small: { fontFamily, fontSize: 14, lineHeight: 20, letterSpacing: 0.1, color: C.inkSoft },
  tiny: { fontFamily, fontSize: 12, lineHeight: 16, letterSpacing: 0.2, color: C.muted },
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
