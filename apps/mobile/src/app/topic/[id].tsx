import { useQuery } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import type { ArticleSummaryDto } from '@nutrialert/shared';
import { api, errorMessage } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { Button, Empty, ErrorView, H, Loading, Screen, PagedList } from '@/components/ui';
import { ArticleRow } from '@/components/ArticleRow';

export default function TopicScreen() {
  const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
  const { t, lang } = useI18n();
  const q = useQuery({
    queryKey: ['articles', lang, 'topic', id],
    queryFn: () => api<ArticleSummaryDto[]>('/articles', { query: { categoryId: id } }),
  });

  return (
    <Screen edges={[]} onRefresh={() => q.refetch()}>
      <Stack.Screen options={{ title: name ?? '' }} />
      <H>{name}</H>
      {q.isLoading ? (
        <Loading />
      ) : q.error ? (
        <ErrorView message={errorMessage(q.error)} onRetry={() => q.refetch()} />
      ) : q.data?.length ? (
        <PagedList items={q.data} size={8} keyOf={(a) => a.id} render={(a) => <ArticleRow a={a} />} />
      ) : (
        <Empty icon="book-outline" message={t('learn.empty')} />
      )}
      <Button
        title={t('quiz.start')}
        icon="help-circle-outline"
        variant="secondary"
        onPress={() => router.push({ pathname: '/quiz/play', params: { categoryId: id, mode: 'PRACTICE' } })}
      />
    </Screen>
  );
}
