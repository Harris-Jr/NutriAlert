import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { Linking, Text, View } from 'react-native';
import type { AlertDto } from '@nutrialert/shared';
import { api, errorMessage } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { S, useTheme, font } from '@/components/theme';
import { Card, ErrorView, FallbackNotice, H, Loading, Row, Screen, Small, Tag } from '@/components/ui';

export default function AlertDetail() {
  const { C, T } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, lang } = useI18n();
  const q = useQuery({ queryKey: ['alert', lang, id], queryFn: () => api<AlertDto>(`/alerts/${id}`) });
  if (q.isLoading) return <Loading />;
  if (q.error || !q.data) return <ErrorView message={errorMessage(q.error)} onRetry={() => q.refetch()} />;
  const a = q.data;

  const facts: [string, string | null][] = [
    [t('alerts.product'), a.productName],
    [t('alerts.batch'), a.batchInfo],
    [t('alerts.region'), a.region],
  ];

  return (
    <Screen edges={[]}>
      <Row style={{ flexWrap: 'wrap' }}>
        {a.kind === 'OFFICIAL' ? (
          <Tag label={t('alerts.official')} tone="zambezi" icon="shield-checkmark" />
        ) : (
          <Tag label={t('alerts.educational')} tone="leaf" icon="bulb-outline" />
        )}
        {a.severity === 'CRITICAL' && <Tag label={t('alerts.critical')} tone="danger" icon="warning" />}
        {a.severity === 'WARNING' && <Tag label={t('alerts.warning')} tone="maize" icon="warning-outline" />}
      </Row>
      <FallbackNotice fallback={a.fallback} />
      <H level="display">{a.title}</H>
      <Text style={T.body}>{a.body}</Text>

      {facts.some(([, v]) => v) && (
        <Card>
          {facts
            .filter(([, v]) => v)
            .map(([k, v]) => (
              <View key={k} style={{ gap: 2 }}>
                <Small>{k}</Small>
                <Text style={[T.body, { ...font('600') }]}>{v}</Text>
              </View>
            ))}
        </Card>
      )}

      <Card tone="zambezi">
        <Text style={[T.heading, { color: C.zambezi }]}>{t('alerts.source', { source: a.sourceName })}</Text>
        <Small>{t('alerts.issued', { date: new Date(a.issuedAt).toLocaleDateString() })}</Small>
        {a.sourceUrl?.startsWith('https://') && (
          <Text
            style={[T.small, { color: C.zambezi, textDecorationLine: 'underline', marginTop: S.xs }]}
            onPress={() => Linking.openURL(a.sourceUrl!)}
          >
            {a.sourceUrl}
          </Text>
        )}
      </Card>
    </Screen>
  );
}
