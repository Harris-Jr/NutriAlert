import { useQuery } from '@tanstack/react-query';
import { Linking, Text, View, useWindowDimensions } from 'react-native';
import type { SourceRef } from '@nutrialert/shared';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { S, useTheme, font } from '@/components/theme';
import { Card, Disclaimer, Screen, Small } from '@/components/ui';
import { BrandLogo } from '@/components/BrandLogo';

export default function About() {
  const { C, T } = useTheme();
  const { t } = useI18n();
  const width = useWindowDimensions().width;
  const sources = useQuery({ queryKey: ['sources'], queryFn: () => api<SourceRef[]>('/sources') });
  return (
    <Screen edges={[]}>
      {/* The full logo already carries the name and both slogans. */}
      <BrandLogo variant={width >= 440 ? 'full' : 'stacked'} width={width >= 440 ? 400 : 200} style={{ alignSelf: 'center', marginVertical: 12 }} />
      <Disclaimer text={t('disclaimer.general')} />
      <Disclaimer text={t('disclaimer.foodEstimate')} />
      <Text style={T.heading}>{t('common.sources')}</Text>
      {sources.data?.map((s) => (
        <Card key={s.id}>
          <Text
            style={[
              T.body,
              { ...font('600') },
              s.url ? { color: C.zambezi, textDecorationLine: 'underline' } : null,
            ]}
            onPress={s.url && /^https?:\/\//i.test(s.url) ? () => Linking.openURL(s.url!) : undefined}
          >
            {s.title}
          </Text>
          <Small>{[s.publisher, s.year].filter(Boolean).join(', ')}</Small>
        </Card>
      ))}
      <View style={{ height: S.lg }} />
    </Screen>
  );
}
