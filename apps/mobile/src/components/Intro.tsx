import { useEffect, useState, type ReactNode } from 'react';
import { Appear } from './motion';
import { BrandLogo } from './BrandLogo';
import { View, Text } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { usePathname } from 'expo-router';
import type { CategoryDto, ArticleSummaryDto } from '@nutrialert/shared';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { useTheme } from './theme';
import { Screen, H, Row, Small, Button, Chip } from './ui';
function useInterests() {
  const { user } = useAuth();
  const id = 'na.interests.' + (user?.id ?? 'guest');
  const client = useQueryClient();
  const { data = [] } = useQuery<string[]>({
    queryKey: [id],
    queryFn: async () => JSON.parse((await AsyncStorage.getItem(id)) ?? '[]') as string[],
    staleTime: Infinity,
    networkMode: 'always',
  });
  function toggle(value: string) {
    const next = data.includes(value) ? data.filter((x) => x !== value) : [...data, value];
    client.setQueryData([id], next);
    void AsyncStorage.setItem(id, JSON.stringify(next)).catch(() => {});
  }
  return { data, toggle };
}
export function useLessons() {
  const { data: interests } = useInterests();
  const { lang } = useI18n(),
    { user } = useAuth();
  const query = useQuery({
    queryKey: ['articles', lang, 'latest', user?.id ?? 'guest'],
    queryFn: () => api<ArticleSummaryDto[]>('/articles'),
  });
  const list = query.data ?? [];
  const featured =
    list.find((a) => !a.read && interests.includes(a.categoryId)) ?? list.find((a) => !a.read) ?? list[0];
  return { query, featured };
}
export function Interests({ compact = false }: { compact?: boolean }) {
  const { t, lang } = useI18n();
  const { data, toggle } = useInterests();
  const cats = useQuery({ queryKey: ['categories', lang], queryFn: () => api<CategoryDto[]>('/categories') });
  if (!cats.data?.length)
    return <Button title={t('common.retry')} loading={cats.isLoading} onPress={() => void cats.refetch()} />;
  return (
    <View style={{ gap: 12 }}>
      {!compact && <H level="heading">{t('nav.interests')}</H>}
      <Small>{t('nav.pick')}</Small>
      <Row style={{ flexWrap: 'wrap' }}>
        {cats.data.map((c) => (
          <Chip key={c.id} selected={data.includes(c.id)} label={c.name} onPress={() => toggle(c.id)} />
        ))}
      </Row>
    </View>
  );
}
export function Intro({ children }: { children: ReactNode }) {
  const { C, T } = useTheme(),
    { t, lang } = useI18n(),
    { ready, user } = useAuth();
  const path = usePathname();
  const [done, setDone] = useState<boolean | null>(null);
  const [step, advance] = useState(false);
  // The logo steps down to the emblem to make room for the topic chips.
  // Fixed-height slot, so nothing below it jumps while it cross-fades.
  useEffect(() => {
    AsyncStorage.getItem('na.welcome')
      .then((v) => setDone(!!v))
      .catch(() => setDone(false));
  }, []);
  const cats = useQuery({
    queryKey: ['categories', lang],
    queryFn: () => api<CategoryDto[]>('/categories'),
    enabled: done === false,
  });
  function finish() {
    setDone(true);
    void AsyncStorage.setItem('na.welcome', '1').catch(() => {});
  }
  if (done || user || path !== '/') return <>{children}</>;
  if (done === null || !ready) return <View style={{ flex: 1, backgroundColor: C.paper }} />;
  return (
    <Screen edges={['top', 'bottom']} padded={false}>
      <View style={{ alignItems: 'center', justifyContent: 'center', paddingTop: 28, height: 248 }}>
        <Appear key={step ? 'symbol' : 'stacked'} kind="fade">
          {step ? (
            <BrandLogo variant="symbol" width={112} />
          ) : (
            <BrandLogo variant="stacked" width={220} />
          )}
        </Appear>
      </View>
      <View style={{ padding: 24, flexGrow: 1, gap: 20 }}>
        <Appear key={step ? 'topics' : 'welcome'} kind="fade" style={{ gap: 20 }}>
          {step ? (
            <Interests />
          ) : (
            // The logo above already names the app, so no separate welcome title.
            <Text style={[T.body, { textAlign: 'center', color: C.inkSoft, fontSize: 17, lineHeight: 26, maxWidth: 320, alignSelf: 'center' }]}>
              {t('nav.intro')}
            </Text>
          )}
        </Appear>
        <View style={{ flexGrow: 1 }} />
        <Button
          title={step ? t('common.continue') : t('nav.begin')}
          onPress={() => (!step && cats.data?.length ? advance(true) : finish())}
        />
        {step ? (
          <Button variant="ghost" title={t('common.back')} onPress={() => advance(false)} />
        ) : (
          <Button variant="secondary" title={t('nav.guest')} onPress={finish} />
        )}
      </View>
    </Screen>
  );
}
