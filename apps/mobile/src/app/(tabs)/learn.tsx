import { Text } from 'react-native';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Screen, H, Loading, ErrorView, Small } from '@/components/ui';
import { useTheme } from '@/components/theme';
import { useI18n } from '@/lib/i18n';
import { useLessons } from '@/components/Intro';
import { errorMessage } from '@/lib/api';
import { PressableScale } from '@/components/motion';
import { useQuery } from '@tanstack/react-query';
import { View } from 'react-native';
import type { FactDto } from '@nutrialert/shared';
import { api } from '@/lib/api';
import { FactCard } from '@/components/FactCard';
export default function Learn() {
  const { C, T } = useTheme(),
    { t, lang } = useI18n(),
    { featured, query } = useLessons();
  // Today's two cards. They stay the same all day and rotate through every published card.
  const today = useQuery({
    queryKey: ['facts', 'today', lang],
    queryFn: () => api<{ didYouKnow: FactDto | null; mythBuster: FactDto | null }>('/facts/today'),
    staleTime: 60 * 60 * 1000,
  });
  return (
    <Screen onRefresh={() => Promise.all([query.refetch(), today.refetch()])} edges={[]}>
      <H level="display">{t('tabs.learn')}</H>
      {featured ? (
        <PressableScale
          accessibilityRole="button"
          style={{ gap: 15, paddingBottom: 12 }}
          onPress={() => router.push({ pathname: '/article/[slug]', params: { slug: featured.slug } })}
        >
          <Image
            source={featured.coverImageUrl || require('../../../assets/market.jpg')}
            style={{ width: '100%', aspectRatio: 1.6, borderRadius: 22 }}
          />
          <H>{featured.title}</H>
          <Text style={[T.heading, { color: C.leaf }]}>{t('nav.start')} →</Text>
        </PressableScale>
      ) : query.isLoading ? (
        <Loading />
      ) : query.error ? (
        <ErrorView message={errorMessage(query.error)} onRetry={() => query.refetch()} />
      ) : (
        <Small>{t('nav.empty')}</Small>
      )}
      {(today.data?.didYouKnow || today.data?.mythBuster) && (
        <View style={{ gap: 12, paddingBottom: 12 }}>
          {today.data.didYouKnow && <FactCard fact={today.data.didYouKnow} />}
          {today.data.mythBuster && <FactCard fact={today.data.mythBuster} />}
        </View>
      )}
      {(['topics', 'facts', 'quiz'] as const).map((route) => (
        <PressableScale
          key={route}
          accessibilityRole="button"
          onPress={() => router.push(route === 'topics' ? '/topics' : route === 'facts' ? '/facts' : '/quiz')}
          style={{
            minHeight: 56,
            borderTopWidth: 1,
            borderColor: C.line,
            alignItems: 'center',
            flexDirection: 'row',
          }}
        >
          <Text style={[T.body, { flex: 1 }]}>{t(route === 'topics' ? 'nav.browse' : route === 'facts' ? 'facts.browse' : 'nav.games')}</Text>
          <Ionicons name="chevron-forward" size={19} color={C.inkSoft} />
        </PressableScale>
      ))}
    </Screen>
  );
}
