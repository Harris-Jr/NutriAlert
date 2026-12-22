import { router } from 'expo-router';
import { Text, View } from 'react-native';
import type { ArticleSummaryDto } from '@nutrialert/shared';
import { useI18n } from '@/lib/i18n';
import { S, useTheme } from './theme';
import { Card, FallbackNotice, Small, Tag } from './ui';

export function ArticleRow({ a }: { a: ArticleSummaryDto }) {
  const { T } = useTheme();
  const { t } = useI18n();
  return (
    <Card onPress={() => router.push({ pathname: '/article/[slug]', params: { slug: a.slug } })}>
      <Text style={T.heading}>{a.title}</Text>
      <Small>{a.summary}</Small>
      <View style={{ flexDirection: 'row', gap: S.sm, flexWrap: 'wrap' }}>
        <Tag label={t('common.minutes', { n: a.readMinutes })} tone="muted" icon="time-outline" />
        {a.read && <Tag label={t('learn.done')} tone="leaf" icon="checkmark" />}
      </View>
      <FallbackNotice fallback={a.fallback} />
    </Card>
  );
}
