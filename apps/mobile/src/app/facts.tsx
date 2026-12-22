import { useInfiniteQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';
import type { FactDto, Paginated } from '@nutrialert/shared';
import { api, errorMessage } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { S } from '@/components/theme';
import { FactCard } from '@/components/FactCard';
import { Button, Empty, ErrorView, Loading, Screen, Segmented, Small } from '@/components/ui';

type Filter = 'all' | 'DID_YOU_KNOW' | 'MYTH_BUSTER';

export default function FactsScreen() {
  const { t, lang } = useI18n();
  const [filter, setFilter] = useState<Filter>('all');
  const q = useInfiniteQuery({
    queryKey: ['facts', lang, filter],
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      api<Paginated<FactDto>>('/facts', { query: { page: pageParam, pageSize: 20, kind: filter === 'all' ? undefined : filter } }),
    getNextPageParam: (last) => (last.page * last.pageSize < last.total ? last.page + 1 : undefined),
  });
  const items = q.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <Screen edges={[]}>
      <Segmented<Filter>
        value={filter}
        onChange={setFilter}
        options={[
          { value: 'all', label: t('facts.all') },
          { value: 'DID_YOU_KNOW', label: t('facts.facts') },
          { value: 'MYTH_BUSTER', label: t('facts.myths') },
        ]}
      />
      {q.isLoading ? (
        <Loading />
      ) : q.error ? (
        <ErrorView message={errorMessage(q.error)} onRetry={() => q.refetch()} />
      ) : !items.length ? (
        <Empty icon="bulb-outline" message={t('facts.empty')} />
      ) : (
        <View>
          {items.map((f) => (
            <FactCard key={f.id} fact={f} compact />
          ))}
          {q.hasNextPage && (
            <View style={{ paddingTop: S.md }}>
              <Button
                title={t('facts.loadMore')}
                variant="secondary"
                onPress={() => q.fetchNextPage()}
                loading={q.isFetchingNextPage}
              />
            </View>
          )}
        </View>
      )}
      <Small>{t('facts.educational')}</Small>
    </Screen>
  );
}
