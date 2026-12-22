import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs, type BottomTabBarProps } from 'expo-router/js-tabs';
import Animated, { runOnJS, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming, Easing } from 'react-native-reanimated';
import { EASE_OUT, PressableScale, SPRING } from '@/components/motion';
import { router } from 'expo-router';
import { View, Text, Modal, Pressable, Platform, useWindowDimensions } from 'react-native';
import { BrandLogo } from '@/components/BrandLogo';
import { useState, useEffect, useRef } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme, MAX_WIDTH } from '@/components/theme';
import { useI18n } from '@/lib/i18n';
import type { IconName } from '@/components/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { AlertDto } from '@nutrialert/shared';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Intro } from '@/components/Intro';

function Header() {
  const { C, T, dark } = useTheme(),
    { t, lang } = useI18n(),
    { top } = useSafeAreaInsets();
  const narrow = useWindowDimensions().width < 340;
  // One value drives the menu in both directions. Opening while it is still
  // closing reverses from wherever it is, instead of restarting.
  const [open, setOpenState] = useState(false);
  const [mounted, setMounted] = useState(false);
  const reduce = useReducedMotion();
  const shown = useSharedValue(0);
  function setOpen(next: boolean) {
    setOpenState(next);
    if (next) {
      setMounted(true);
      shown.value = withTiming(1, { duration: 200, easing: EASE_OUT });
    } else {
      // Exit is quicker than entry: the system is answering, not presenting.
      shown.value = withTiming(0, { duration: 130, easing: Easing.out(Easing.quad) }, (done) => {
        if (done) runOnJS(setMounted)(false);
      });
    }
  }
  const scrimStyle = useAnimatedStyle(() => ({ opacity: shown.value }));
  const menuStyle = useAnimatedStyle(() => ({
    opacity: shown.value,
    transform: reduce ? [] : [{ scale: 0.96 + shown.value * 0.04 }],
  }));
  const client = useQueryClient();
  const {data:seen} = useQuery({
    queryKey:['noticeSeen'],
    queryFn:() => AsyncStorage.getItem('na.seen'),
    networkMode:'always',
    staleTime:Infinity,
  });
  const { data } = useQuery({ queryKey: ['alerts', lang], queryFn: () => api<AlertDto[]>('/alerts') });
  const newest = data?.find((a) => a.kind === 'OFFICIAL')?.id;
  const unread = newest && newest !== seen;
  useEffect(() => {
    if (!open || Platform.OS !== 'web') return;
    function close(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('keydown', close);
    return () => document.removeEventListener('keydown', close);
  }, [open]);
  const dot = <View style={{ height: 9, width: 9, borderRadius: 5, backgroundColor: C.leaf }} />;
  return (
    <View style={{ backgroundColor: C.paper, paddingTop: top + 8 }}>
      <View
        style={{
          alignSelf: 'center',
          maxWidth: MAX_WIDTH,
          width: '100%',
          paddingHorizontal: 18,
          flexDirection: 'row',
          gap: 12,
          alignItems: 'center',
          paddingBottom: 6,
        }}
      >
        <PressableScale
          accessibilityLabel={t('nav.menu')}
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          onPress={() => setOpen(true)}
          scaleTo={0.92}
          hoverStyle={{ backgroundColor: C.pill }}
          style={{
            borderWidth: 1,
            borderColor: C.line,
            borderRadius: 25,
            width: 44,
            height: 44,
            paddingLeft: 11,
            gap: 6,
            justifyContent: 'center',
          }}
        >
          {[21, 14].map((width) => (
            <View key={width} style={{ height: 2.4, width, borderRadius: 3, backgroundColor: C.ink }} />
          ))}
          {unread ? <View style={{ position: 'absolute', right: 0, top: 1 }}>{dot}</View> : null}
        </PressableScale>
        {/* Compact horizontal mark; the emblem alone on very narrow screens. */}
        {narrow ? <BrandLogo variant="symbol" width={40} /> : <BrandLogo variant="horizontal" width={132} />}
      </View>
      <Modal transparent visible={mounted} animationType="none" onRequestClose={() => setOpen(false)}>
        <View style={{ flex: 1 }}>
          {mounted && (
            <Animated.View
              pointerEvents={open ? 'auto' : 'none'}
              style={[{ position: 'absolute', inset: 0, backgroundColor: '#07151124' }, scrimStyle]}
            >
              <Pressable
                accessibilityLabel={t('common.cancel')}
                accessibilityRole="button"
                onPress={() => setOpen(false)}
                style={{ flex: 1 }}
              />
            </Animated.View>
          )}
          <View
            pointerEvents="box-none"
            style={{
              maxWidth: MAX_WIDTH,
              width: '100%',
              alignSelf: 'center',
              marginTop: top + 62,
              paddingHorizontal: 18,
            }}
          >
            {mounted && (
            <Animated.View
              pointerEvents={open ? 'auto' : 'none'}
              style={[menuStyle, {
                width: 240,
                maxWidth: '100%',
                paddingHorizontal: 8,
                paddingVertical: 6,
                backgroundColor: C.paper,
                borderRadius: 20,
                borderWidth: dark ? 1 : 0,
                borderColor: C.line,
                boxShadow: '0px 10px 30px rgba(0,0,0,0.14), 0px 1px 3px rgba(0,0,0,0.08)',
                // Grows out of the menu button, not from its own centre.
                transformOrigin: 'top left',
              }]}
            >
              {(['alerts', 'settings'] as const).map((item, i) => (
                <Pressable
                  key={item}
                  accessibilityRole="button"
                  onPress={() => {
                    setOpen(false);
                    if (!i && newest) {
                      client.setQueryData(['noticeSeen'],newest);
                      void AsyncStorage.setItem('na.seen', newest).catch(() => {});
                    }
                    router.push(i ? '/settings' : '/alerts');
                  }}
                  // Highlight on touch-down, like a native menu row.
                  style={(state) => ({
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 13,
                    minHeight: 54,
                    paddingHorizontal: 10,
                    borderRadius: 13,
                    backgroundColor: state.pressed
                      ? C.pill
                      : (state as { hovered?: boolean }).hovered
                        ? C.white
                        : 'transparent',
                  })}
                >
                  <Ionicons name={i ? 'settings-outline' : 'notifications-outline'} color={C.ink} size={23} />
                  <Text style={[T.heading, { flex: 1 }]}>{i ? t('nav.settings') : t('tabs.alerts')}</Text>
                  {!i && unread ? dot : <Ionicons name="chevron-forward" color={C.muted} size={16} />}
                </Pressable>
              ))}
            </Animated.View>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}
const TAB_ICONS: Record<string, [IconName, IconName]> = {
  index: ['home-outline', 'home'],
  scan: ['scan-outline', 'scan'],
  learn: ['school-outline', 'school'],
};

/** Tab bar with a single pill that slides to the selected tab. */
function TabBar({ state, descriptors, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const { C } = useTheme();
  const [width, setWidth] = useState(0);
  const count = state.routes.length;
  const slot = width / count;
  // Scan is the main action, so its icon and selection pill are a little larger.
  const size = (name: string) => (name === 'scan' ? { w: 78, h: 48, icon: 31 } : { w: 66, h: 40, icon: 25 });
  const x = useSharedValue(0);
  const w = useSharedValue(66);
  const h = useSharedValue(40);
  const placed = useRef(false);
  useEffect(() => {
    if (!slot) return;
    const { w: tw, h: th } = size(state.routes[state.index].name);
    const target = state.index * slot + (slot - tw) / 2;
    if (placed.current) {
      x.value = withSpring(target, SPRING.move);
      w.value = withSpring(tw, SPRING.move);
      h.value = withSpring(th, SPRING.move);
    } else {
      x.value = target;
      w.value = tw;
      h.value = th;
    }
    placed.current = true;
  }, [state.index, slot, x, w, h, state.routes]);
  const pill = useAnimatedStyle(() => ({
    width: w.value,
    height: h.value,
    top: 31 - h.value / 2,
    transform: [{ translateX: x.value }],
  }));
  return (
    <View style={{ backgroundColor: C.paper, paddingBottom: insets.bottom }}>
      <View style={{ width: '100%', maxWidth: 520, alignSelf: 'center', paddingHorizontal: '6%' }}>
      <View
        role="tablist"
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        style={{ flexDirection: 'row', height: 62, alignItems: 'center' }}
      >
        {width > 0 && (
          <Animated.View
            pointerEvents="none"
            style={[
              { position: 'absolute', left: 0, borderRadius: 24, backgroundColor: C.pill },
              pill,
            ]}
          />
        )}
        {state.routes.map((route, i) => {
          const focused = i === state.index;
          const { options } = descriptors[route.key];
          const [outline, solid] = TAB_ICONS[route.name] ?? ['ellipse-outline', 'ellipse'];
          return (
            <PressableScale
              key={route.key}
              role="tab"
              accessibilityRole="tab"
              accessibilityLabel={options.tabBarAccessibilityLabel ?? options.title}
              accessibilityState={{ selected: focused }}
              scaleTo={0.9}
              onPress={() => {
                const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (!focused && !event.defaultPrevented) navigateToTab(route.key);
              }}
              style={{ flex: 1, height: route.name === 'scan' ? 52 : 44, alignItems: 'center', justifyContent: 'center' }}
            >
              <Ionicons name={focused ? solid : outline} size={size(route.name).icon} color={focused ? C.ink : C.inkSoft} />
            </PressableScale>
          );
        })}
      </View>
      </View>
    </View>
  );
}

export default function TabLayout() {
  const { t } = useI18n();
  return (
    <Intro>
      <Tabs
        tabBar={(props) => <TabBar {...props} />}
        screenOptions={{
          header: () => <Header />,
          tabBarShowLabel: false,
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: t('nav.home'),
            tabBarAccessibilityLabel: t('nav.home'),
          }}
        />
        <Tabs.Screen
          name="scan"
          options={{
            title: t('tabs.scan'),
            tabBarAccessibilityLabel: t('tabs.scan'),
          }}
        />
        <Tabs.Screen
          name="learn"
          options={{
            title: t('tabs.learn'),
            tabBarAccessibilityLabel: t('tabs.learn'),
          }}
        />
      </Tabs>
    </Intro>
  );
}
