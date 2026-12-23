import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { Linking, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { DISCLAIMERS, type ArticleDto } from '@nutrialert/shared';
import { api, errorMessage } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { SuccessTick } from '@/components/motion-kit';
import { useAuth } from '@/lib/auth';
import { R, S, useTheme, font } from '@/components/theme';
import { Markdown } from '@/components/Markdown';
import {
  Button,
  Card,
  Disclaimer,
  ErrorView,
  FallbackNotice,
  H,
  Loading,
  Row,
  Screen,
  Small,
  Tag,
} from '@/components/ui';

export default function ArticleScreen() {
  const { C, T } = useTheme();
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { t, lang } = useI18n();
  const { user } = useAuth();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['article', lang, slug], queryFn: () => api<ArticleDto>(`/articles/${slug}`) });
  const markRead = useMutation({
    mutationFn: () => api(`/articles/${q.data!.id}/read`, { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['articles'] }),
  });

  if (q.isLoading) return <Loading />;
  if (q.error || !q.data) return <ErrorView message={errorMessage(q.error)} onRetry={() => q.refetch()} />;
  const a = q.data;

  return (
    <Screen edges={[]}>
      {a.coverImageUrl ? (
        <Image
          source={a.coverImageUrl}
          style={{ width: '100%', aspectRatio: 16 / 9, borderRadius: R.md }}
          contentFit="cover"
        />
      ) : null}
      <FallbackNotice fallback={a.fallback} />
      <H level="display">{a.title}</H>
      <Row style={{ flexWrap: 'wrap' }}>
        <Tag label={t('common.minutes', { n: a.readMinutes })} tone="muted" icon="time-outline" />
        {a.verifiedAt && (
          <Tag
            label={t('learn.reviewedOn', { date: new Date(a.verifiedAt).toLocaleDateString() })}
            tone="leaf"
            icon="checkmark-circle"
          />
        )}
      </Row>
      <Text style={[T.reading, { color: C.inkSoft, fontSize: 19, lineHeight: 28 }]}>{a.summary}</Text>
      <Markdown source={a.body} />

      {a.sources.length > 0 && (
        <Card tone="zambezi">
          <Text style={[T.heading, { color: C.zambezi }]}>{t('common.sources')}</Text>
          {a.sources.map((s) => (
            <View key={s.id} style={{ gap: 2 }}>
              <Text
                style={[
                  T.small,
                  { color: C.ink, ...font('600') },
                  s.url ? { textDecorationLine: 'underline' } : null,
                ]}
                onPress={s.url && /^https?:\/\//i.test(s.url) ? () => Linking.openURL(s.url!) : undefined}
              >
                {s.title}
                {s.section ? `, ${s.section}` : ''}
              </Text>
              {s.publisher && <Small>{[s.publisher, s.year].filter(Boolean).join(', ')}</Small>}
            </View>
          ))}
        </Card>
      )}

      {user && markRead.isSuccess ? (
        // Circle first, then the tick: 470 ms.
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: S.md, minHeight: 52 }} accessibilityLiveRegion="polite">
          <SuccessTick size={32} color={C.leaf} onColor={C.onLeaf} />
          <Text style={[T.heading, { color: C.leafDark }]}>{t('learn.read_done')}</Text>
        </View>
      ) : user ? (
        <Button
          title={t('learn.markRead')}
          icon="checkmark-done-outline"
          variant="secondary"
          loading={markRead.isPending}
          onPress={() => markRead.mutate()}
        />
      ) : (
        <Small style={{ textAlign: 'center' }}>{t('common.signInToSave')}</Small>
      )}
      <View style={{ gap: S.sm }}>
        <Disclaimer text={t('disclaimer.general') || DISCLAIMERS.general} />
      </View>
    </Screen>
  );
}
