import { Text, View, useWindowDimensions } from 'react-native';
import { PressableScale } from '@/components/motion';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Screen, H, Button, Small } from '@/components/ui';
import { useTheme, font } from '@/components/theme';
import { useI18n } from '@/lib/i18n';
import { useAuth } from '@/lib/auth';
import { useLessons } from '@/components/Intro';
export default function Home() {
  const { C, T } = useTheme(),
    { t } = useI18n(),
    { user } = useAuth();
  const { featured, query } = useLessons();
  const { height, width } = useWindowDimensions();
  const size = Math.min(376, width * 0.82, height * 0.365);
  const name = user?.name?.trim().split(/\s+/)[0];
  return (
    <Screen edges={[]} onRefresh={() => query.refetch()}>
      <H level="heading">{name ? t('nav.hi', { name }) : t('nav.noName')}</H>
      <Image
        source={require('../../../assets/meal.png')}
        style={{ alignSelf: 'center', width: size, height: size }}
        contentFit="contain"
      />
      <H level="display" style={{ textAlign: 'center', fontSize: Math.min(29, width * 0.068) }}>
        {t('nav.plate')}
      </H>
      <Button title={t('nav.scan')} icon="scan-outline" onPress={() => router.navigate('/scan')} />
      <View style={{ marginTop: 10, gap: 12 }}>
        <H level="heading">{featured ? t('nav.suggested') : t('nav.latest')}</H>
        <PressableScale
          accessibilityRole="button"
          scaleTo={0.98}
          onPress={() =>
            featured
              ? router.push({ pathname: '/article/[slug]', params: { slug: featured.slug } })
              : router.navigate('/learn')
          }
          style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}
        >
          <Image
            source={featured?.coverImageUrl || require('../../../assets/market.jpg')}
            style={{ width: 68, height: 56, borderRadius: 14 }}
          />
          <View style={{ flex: 1 }}>
            <Text numberOfLines={2} style={[T.body, { ...font('600') }]}>
              {featured?.title || t('nav.browse')}
            </Text>
            {featured && <Small>{t('common.minutes', { n: featured.readMinutes })}</Small>}
          </View>
          <Ionicons name="chevron-forward" color={C.inkSoft} size={19} />
        </PressableScale>
      </View>
    </Screen>
  );
}
