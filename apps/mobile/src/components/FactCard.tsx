import { Text, View } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import type { FactDto } from '@nutrialert/shared';
import { useI18n } from '@/lib/i18n';
import { PressableScale } from './motion';
import { R, S, font, useTheme } from './theme';
import { Tag } from './ui';

type Verdict = NonNullable<FactDto['verdict']>;
const VERDICT_TONE: Record<Verdict, 'danger' | 'maize' | 'leaf' | 'zambezi' | 'muted'> = {
  FALSE: 'danger',
  NEEDS_CONTEXT: 'maize',
  TRUE: 'leaf',
  FOOD_SAFETY: 'danger',
  INSUFFICIENT_EVIDENCE: 'muted',
  CULTURAL_PRACTICE: 'zambezi',
};

export function VerdictTag({ verdict }: { verdict: FactDto['verdict'] }) {
  const { t } = useI18n();
  if (!verdict) return null;
  return <Tag label={t(`facts.verdict.${verdict}` as never)} tone={VERDICT_TONE[verdict]} />;
}

export function kindLabel(kind: FactDto['kind'], t: ReturnType<typeof useI18n>['t']) {
  return kind === 'MYTH_BUSTER' ? t('facts.mythBuster') : t('facts.didYouKnow');
}

/**
 * One "Did you know?" or "Myth Buster" card. `compact` is the list row; the
 * default is the larger card used on Learn.
 */
export function FactCard({ fact, compact }: { fact: FactDto; compact?: boolean }) {
  const { C, T } = useTheme();
  const { t } = useI18n();
  const myth = fact.kind === 'MYTH_BUSTER';
  const open = () => router.push({ pathname: '/fact/[slug]', params: { slug: fact.slug } });
  const label = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}>
      <Ionicons
        name={myth ? 'help-circle-outline' : 'bulb-outline'}
        size={18}
        color={myth ? C.ink : C.leaf}
      />
      <Text style={[T.small, font('600'), { color: myth ? C.ink : C.leaf, flex: 1 }]}>{kindLabel(fact.kind, t)}</Text>
      {myth && <VerdictTag verdict={fact.verdict} />}
    </View>
  );
  if (compact) {
    return (
      <PressableScale
        accessibilityRole="button"
        onPress={open}
        scaleTo={0.98}
        style={{ paddingVertical: S.lg, gap: S.sm, borderTopWidth: 1, borderColor: C.line }}
      >
        {label}
        <Text style={[T.reading, { fontSize: 17, lineHeight: 25 }]} numberOfLines={3}>
          {fact.title}
        </Text>
      </PressableScale>
    );
  }
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityHint={t('learn.read')}
      onPress={open}
      scaleTo={0.98}
      style={{
        backgroundColor: myth ? C.white : C.leafSoft,
        borderWidth: myth ? 1 : 0,
        borderColor: C.line,
        borderRadius: R.lg,
        padding: S.lg + 2,
        gap: S.md,
      }}
    >
      {label}
      <Text style={[T.title, { fontSize: 21, lineHeight: 28 }]}>{fact.title}</Text>
      <Text style={[T.small, { color: C.inkSoft }]} numberOfLines={2}>
        {fact.body}
      </Text>
    </PressableScale>
  );
}
