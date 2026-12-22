import Ionicons from '@expo/vector-icons/Ionicons';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { AlertDto } from '@nutrialert/shared';
import { api, errorMessage } from '@/lib/api';
import { enablePush, pushSupported } from '@/lib/push';
import { useI18n } from '@/lib/i18n';
import { MAX_WIDTH, S, useTheme, type Palette } from '@/components/theme';
import { Button, Card, Empty, ErrorView, FallbackNotice, H, Loading, Row, Small, Tag } from '@/components/ui';

function severityTone(a: AlertDto) {
  return a.severity === 'CRITICAL' ? 'danger' : a.kind === 'OFFICIAL' ? 'zambezi' : 'leaf';
}

export default function AlertsScreen() {
  const { C, T } = useTheme();
  const styles = makeStyles(C);
  const { t, lang } = useI18n();
  const q = useQuery({ queryKey: ['alerts', lang], queryFn: () => api<AlertDto[]>('/alerts') });
  const [pushState, setPushState] = useState<'idle' | 'on' | 'off'>('idle');

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.paper }} edges={['bottom']}>
      <ScrollView
        contentContainerStyle={{ alignItems: 'center' }}
        refreshControl={
          <RefreshControl refreshing={q.isRefetching} onRefresh={() => void q.refetch()} tintColor={C.leaf} />
        }
      >
        <View style={styles.inner}>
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
            q.data.map((a) => (
              <Card
                key={a.id}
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
            ))
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    inner: { width: '100%', maxWidth: MAX_WIDTH, padding: S.lg, gap: S.lg, paddingBottom: S.xxl },
  });
