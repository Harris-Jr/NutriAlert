import { useQuery } from '@tanstack/react-query';
import { Linking, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import type { FactDto } from '@nutrialert/shared';
import { api, errorMessage } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { S, font, useTheme } from '@/components/theme';
import { kindLabel, VerdictTag } from '@/components/FactCard';
import { Card, Disclaimer, ErrorView, FallbackNotice, H, Loading, Row, Screen, Small, Tag } from '@/components/ui';

export default function FactScreen() {
  const { C, T } = useTheme();
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { t, lang } = useI18n();
  const q = useQuery({ queryKey: ['fact', lang, slug], queryFn: () => api<FactDto>(`/facts/${slug}`) });
  if (q.isLoading) return <Loading />;
  if (q.error || !q.data) return <ErrorView message={errorMessage(q.error)} onRetry={() => q.refetch()} />;
  const f = q.data;
  const myth = f.kind === 'MYTH_BUSTER';
  const audience = f.audience === 'PREGNANCY' ? t('facts.forPregnancy') : f.audience === 'CHILDREN' ? t('facts.forChildren') : null;
  return (
    <Screen edges={[]}>
      <FallbackNotice fallback={f.fallback} />
      <Row>
        <Ionicons name={myth ? 'help-circle-outline' : 'bulb-outline'} size={20} color={myth ? C.ink : C.leaf} />
        <Text style={[T.small, font('600'), { color: myth ? C.ink : C.leaf }]}>{kindLabel(f.kind, t)}</Text>
      </Row>
      <H level="display" style={{ fontSize: 28, lineHeight: 35 }}>
        {myth ? `“${f.title}”` : f.title}
      </H>
      <Row style={{ flexWrap: 'wrap' }}>
        {myth && <VerdictTag verdict={f.verdict} />}
        {f.context && <Tag label={t('facts.reportedIn', { place: f.context })} tone="muted" icon="location-outline" />}
        {audience && <Tag label={audience} tone="zambezi" />}
      </Row>

      <View style={{ gap: S.sm }}>
        {myth && <H level="heading">{t('facts.evidence')}</H>}
        <Text style={T.reading}>{f.body}</Text>
        {f.detail && <Text style={[T.body, { color: C.inkSoft }]}>{f.detail}</Text>}
      </View>

      {f.sources.length > 0 && (
        <Card tone="zambezi">
          <Text style={[T.heading, { color: C.zambezi }]}>{t('common.sources')}</Text>
          {f.sources.map((s) => (
            <View key={s.id} style={{ gap: 2 }}>
              <Text
                accessibilityRole={s.url ? 'link' : undefined}
                style={[T.small, font('600'), { color: C.ink }, s.url ? { textDecorationLine: 'underline' } : null]}
                onPress={s.url && /^https?:\/\//i.test(s.url) ? () => Linking.openURL(s.url!) : undefined}
              >
                {s.title}
                {s.section ? `, ${s.section}` : ''}
              </Text>
              {(s.publisher || s.year) && <Small>{[s.publisher, s.year].filter(Boolean).join(', ')}</Small>}
            </View>
          ))}
        </Card>
      )}
      {f.verifiedAt && (
        <Small>{t('learn.reviewedOn', { date: new Date(f.verifiedAt).toLocaleDateString() })}</Small>
      )}
      <Disclaimer text={t('facts.educational')} />
    </Screen>
  );
}
