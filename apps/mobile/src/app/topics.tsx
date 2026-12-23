import Ionicons from '@expo/vector-icons/Ionicons';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import type { ArticleSummaryDto, CategoryDto } from '@nutrialert/shared';
import { api, errorMessage } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { useAuth } from '@/lib/auth';
import { R, S, useTheme, type Palette, font } from '@/components/theme';
import { ErrorView, H, Loading, Screen, Small, type IconName, PagedList } from '@/components/ui';
import { ArticleRow } from '@/components/ArticleRow';
import { PressableScale } from '@/components/motion';

export default function LearnScreen() {
  const { C, T } = useTheme();
  const styles = makeStyles(C);
  const { t, lang } = useI18n();
  const { user } = useAuth();
  const cats = useQuery({ queryKey: ['categories', lang], queryFn: () => api<CategoryDto[]>('/categories') });
  const latest = useQuery({
    queryKey: ['articles', lang, 'latest', user?.id ?? 'guest'],
    queryFn: () => api<ArticleSummaryDto[]>('/articles'),
  });

  return (
    <Screen edges={['bottom']} onRefresh={() => Promise.all([cats.refetch(), latest.refetch()])}>
      <View style={{ gap: S.xs }}>
        <H level="display">{t('nav.browse')}</H>
        <Small>{t('learn.subtitle')}</Small>
      </View>

      <H level="heading">{t('learn.topics')}</H>
      {cats.isLoading ? (
        <Loading />
      ) : cats.error ? (
        <ErrorView message={errorMessage(cats.error)} onRetry={() => cats.refetch()} />
      ) : (
        <View style={styles.grid}>
          {cats.data?.map((c) => (
            <PressableScale
              key={c.id}
              onPress={() => router.push({ pathname: '/topic/[id]', params: { id: c.id, name: c.name } })}
              accessibilityRole="button"
              style={styles.topic}
              scaleTo={0.96}
            >
              <Ionicons name={(c.icon as IconName) ?? 'leaf'} size={22} color={C.leaf} />
              <Text style={[T.heading, { fontSize: 15 }]} numberOfLines={2}>
                {c.name}
              </Text>
              <Text style={T.tiny}>{t('learn.guides', { n: c.articleCount })}</Text>
            </PressableScale>
          ))}
        </View>
      )}

      <H level="heading">{t('learn.latest')}</H>
      {latest.data && <PagedList items={latest.data} size={5} keyOf={(a) => a.id} render={(a) => <ArticleRow a={a} />} />}
    </Screen>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    brand: { color: C.leaf, ...font('800'), fontSize: 14 },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: S.sm },
    topic: {
      flexBasis: '47%',
      flexGrow: 1,
      backgroundColor: C.white,
      borderRadius: R.md,
      padding: S.md,
      gap: S.xs,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: C.line,
      borderLeftWidth: 4,
      borderLeftColor: C.maize,
    },
  });
