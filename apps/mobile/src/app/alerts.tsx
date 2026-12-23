import Ionicons from '@expo/vector-icons/Ionicons';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, Text, View } from 'react-native';
import type { AlertDto } from '@nutrialert/shared';
import { api, errorMessage } from '@/lib/api';
import { enablePush, pushSupported } from '@/lib/push';
import { useI18n } from '@/lib/i18n';
import { S, useTheme } from '@/components/theme';
import { Button, Card, Empty, ErrorView, FallbackNotice, Loading, PagedList, Row, Screen, Small, Tag } from '@/components/ui';

function severityTone(a: AlertDto) {
  return a.severity === 'CRITICAL' ? 'danger' : a.kind === 'OFFICIAL' ? 'zambezi' : 'leaf';
}

export default function AlertsScreen() {
  const { C, T } = useTheme();
  const { t, lang } = useI18n();
  const q = useQuery({ queryKey: ['alerts', lang], queryFn: () => api<AlertDto[]>('/alerts') });
  const [pushState, setPushState] = useState<'idle' | 'on' | 'off'>('idle');

  return (
    <Screen edges={['bottom']} onRefresh={() => q.refetch()}>
          <View style={{ gap: S.xs }}>
            <Small>{t('alerts.subtitle')}</Small>
          </View>

          {pushSupported() && pushState !== 'on' && (
            <Button
              title={t('alerts.enablePush')}
              icon="notifications-outline"
              variant="secondary"
              onPress={async () => setPushState((await enablePush().catch(() => false)) ? 'on' : 'off')}
            />
          )}
          {pushState === 'off' && <Small>{t('nav.pushError')}</Small>}
          {Platform.OS === 'web' && /iphone|ipad|ipod/i.test(navigator.userAgent) && !pushSupported() && (
            <Card tone="zambezi">
              <Text style={[T.heading, { color: C.zambezi }]}>{t('install.iosTitle')}</Text>
              <Small>{t('install.iosSteps')}</Small>
            </Card>
          )}

          {q.isLoading ? (
            <Loading />
          ) : q.error ? (
            <ErrorView message={errorMessage(q.error)} onRetry={() => q.refetch()} />
          ) : !q.data?.length ? (
            <Empty icon="notifications-off-outline" message={t('alerts.empty')} />
          ) : (
            <PagedList
              items={q.data}
              size={8}
              keyOf={(a) => a.id}
              render={(a) => (
              <Card
                tone={severityTone(a) as 'leaf'}
                onPress={() => router.push({ pathname: '/alert/[id]', params: { id: a.id } })}
              >
                <Row style={{ flexWrap: 'wrap' }}>
                  {a.kind === 'OFFICIAL' ? (
                    <Tag label={t('alerts.official')} tone="zambezi" icon="shield-checkmark" />
                  ) : (
                    <Tag label={t('alerts.educational')} tone="leaf" icon="bulb-outline" />
                  )}
                  {a.severity !== 'INFO' && (
                    <Tag
                      label={a.severity === 'CRITICAL' ? t('alerts.critical') : t('alerts.warning')}
                      tone={a.severity === 'CRITICAL' ? 'danger' : 'maize'}
                      icon="warning-outline"
                    />
                  )}
                </Row>
                <Text style={T.heading}>{a.title}</Text>
                <Row>
                  <Ionicons name="business-outline" size={14} color={C.muted} />
                  <Text style={T.tiny}>
                    {t('alerts.source', { source: a.sourceName })} · {new Date(a.issuedAt).toLocaleDateString()}
                  </Text>
                </Row>
                <FallbackNotice fallback={a.fallback} />
              </Card>
              )}
            />
          )}
    </Screen>
  );
}
