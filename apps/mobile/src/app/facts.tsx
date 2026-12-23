import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';
import type { FactDto, Paginated } from '@nutrialert/shared';
import { api, errorMessage } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { FactCard } from '@/components/FactCard';
import { Empty, ErrorView, Loading, Pager, Screen, Segmented, Small } from '@/components/ui';
import { Appear } from '@/components/motion';

const PAGE_SIZE = 10;

type Filter = 'all' | 'DID_YOU_KNOW' | 'MYTH_BUSTER';

export default function FactsScreen() {
  const { t, lang } = useI18n();
  const [filter, setFilter] = useState<Filter>('all');
  const [page, setPage] = useState(1);
  const q = useQuery({
    queryKey: ['facts', lang, filter, page],
    queryFn: () =>
      api<Paginated<FactDto>>('/facts', { query: { page, pageSize: PAGE_SIZE, kind: filter === 'all' ? undefined : filter } }),
    // Keep the current page on screen while the next one loads.
    placeholderData: keepPreviousData,
  });
  const items = q.data?.items ?? [];
  const pageCount = q.data ? Math.max(1, Math.ceil(q.data.total / q.data.pageSize)) : 1;
  return (
    <Screen edges={[]} onRefresh={() => q.refetch()}>
      <Segmented<Filter>
        value={filter}
        onChange={(f) => {
          setFilter(f);
          setPage(1);
        }}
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
          <Appear key={`${filter}-${q.data?.page}`} kind="fade">
            {items.map((f) => (
              <FactCard key={f.id} fact={f} compact />
            ))}
          </Appear>
          <Pager page={page} pageCount={pageCount} onChange={setPage} />
        </View>
      )}
      <Small>{t('facts.educational')}</Small>
    </Screen>
  );
}
