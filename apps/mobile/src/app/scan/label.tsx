import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { IngredientExplanation, NutritionPanel } from '@nutrialert/shared';
import { useScanStore } from '@/lib/scan-store';
import { useI18n } from '@/lib/i18n';
import { R, S, useTheme, type Palette } from '@/components/theme';
import { Button, Card, Disclaimer, Empty, H, Row, Screen, Small, Tag } from '@/components/ui';
import { Appear, PressableScale } from '@/components/motion';

export default function LabelResult() {
  const { C, T } = useTheme();
  const { label } = useScanStore();
  const { t } = useI18n();
  if (!label) return <Empty icon="scan-outline" message={t('scan.subtitle')} />;

  if (label.status === 'UNCLEAR') {
    return (
      <Screen edges={[]}>
        <Empty icon="eye-off-outline" message={label.message ?? t('scan.unclear')} />
        <Button title={t('scan.retake')} icon="camera" onPress={() => router.back()} />
        <Button
          title={t('scan.manual')}
          icon="create-outline"
          variant="secondary"
          onPress={() => router.replace('/scan/manual')}
        />
      </Screen>
    );
  }

  return (
    <Screen edges={[]}>
      {label.demo && (
        <Card tone="maize">
          <Small>{t('nav.sample')}</Small>
        </Card>
      )}
      {label.productName && <H level="display">{label.productName}</H>}

      {label.highlights.length > 0 && (
        <View style={{ gap: S.sm }}>
          <Text style={T.heading}>{t('scan.highlights')}</Text>
          {label.highlights.map((h) => (
            <Card
              key={h.key}
              tone={h.level === 'notice' ? 'maize' : 'white'}
              style={{ flexDirection: 'row', gap: S.sm }}
            >
              <Ionicons
                name={h.level === 'notice' ? 'alert-circle' : 'information-circle-outline'}
                size={20}
                color={h.level === 'notice' ? C.warning : C.inkSoft}
              />
              <Text style={[T.small, { flex: 1, color: C.ink }]}>{h.message}</Text>
            </Card>
          ))}
        </View>
      )}

      {label.allergens.length > 0 && (
        <Card tone="danger">
          <Text style={[T.heading, { color: C.danger }]}>{t('scan.allergens')}</Text>
          <Text style={T.body}>{label.allergens.join(', ')}</Text>
        </Card>
      )}

      {label.nutrition && <Nutrition n={label.nutrition} />}

      {label.ingredients.length > 0 && (
        <View style={{ gap: S.sm }}>
          <Text style={T.heading}>
            {t('scan.ingredients')} ({label.ingredients.length})
          </Text>
          {label.ingredients.map((i, idx) => (
            <IngredientRow key={`${i.raw}-${idx}`} i={i} />
          ))}
        </View>
      )}

      {label.dateMarks.length > 0 && (
        <Card>
          <Text style={T.heading}>{t('scan.dateMarks')}</Text>
          {label.dateMarks.map((d) => (
            <Text key={d.type + d.value} style={T.body}>
              <Text style={{ fontWeight: '700' }}>{d.type}:</Text> {d.value}
            </Text>
          ))}
        </Card>
      )}

      <Disclaimer text={label.disclaimer} />
      <Button title={t('scan.retake')} icon="camera" variant="secondary" onPress={() => router.back()} />
    </Screen>
  );
}

function IngredientRow({ i }: { i: IngredientExplanation }) {
  const { C, T } = useTheme();
  const styles = makeStyles(C);
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const hasInfo = !!(i.purpose || i.relevance);
  return (
    <PressableScale
      onPress={() => hasInfo && setOpen((o) => !o)}
      accessibilityRole="button"
      accessibilityState={{ expanded: open }}
      scaleTo={0.985}
      style={styles.ingredient}
    >
      <Row style={{ justifyContent: 'space-between' }}>
        <Text style={[T.body, { fontWeight: '600', flex: 1 }]}>
          {i.name}
          {i.eNumber ? <Text style={{ color: C.muted }}> ({i.eNumber})</Text> : null}
        </Text>
        <Row gap={4}>
          {i.isAllergen && <Tag label={t('scan.allergens')} tone="danger" />}
          {hasInfo && <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={C.muted} />}
        </Row>
      </Row>
      {open && (
        <Appear style={{ gap: S.xs, marginTop: S.xs }}>
          {i.purpose && <Text style={T.small}>{i.purpose}</Text>}
          {i.relevance && <Text style={[T.small, { color: C.ink }]}>{i.relevance}</Text>}
          {!i.reviewed && <Tag label={t('scan.notReviewed')} tone="muted" icon="sparkles-outline" />}
          {i.source && (
            <Small>
              {t('common.sources')}: {i.source.title}
            </Small>
          )}
        </Appear>
      )}
    </PressableScale>
  );
}

function Nutrition({ n }: { n: NutritionPanel }) {
  const { C, T } = useTheme();
  const styles = makeStyles(C);
  const { t } = useI18n();
  const title = t('scan.nutrition');
  const rows: [string, number | null, string][] = [
    [t('nutrition.energy'), n.energyKcal, 'kcal'],
    [t('nutrition.protein'), n.proteinG, 'g'],
    [t('nutrition.carbs'), n.carbsG, 'g'],
    [`   ${t('nutrition.sugars')}`, n.sugarG, 'g'],
    [t('nutrition.fat'), n.fatG, 'g'],
    [`   ${t('nutrition.saturates')}`, n.saturatedFatG, 'g'],
    [t('nutrition.fibre'), n.fibreG, 'g'],
    [t('nutrition.sodium'), n.sodiumMg, 'mg'],
  ];
  return (
    <Card>
      <Row style={{ justifyContent: 'space-between' }}>
        <Text style={T.heading}>{title}</Text>
        {n.per && <Small>{t('scan.per', { per: n.per })}</Small>}
      </Row>
      {rows
        .filter(([, v]) => v !== null)
        .map(([k, v, u]) => (
          <Row key={k} style={styles.nrow}>
            <Text style={[T.small, { color: C.ink, flex: 1 }]}>{k}</Text>
            <Text style={[T.small, { color: C.ink, fontWeight: '700' }]}>
              {v} {u}
            </Text>
          </Row>
        ))}
      {n.servingSize && <Small>{t('scan.serving', { size: n.servingSize })}</Small>}
    </Card>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    ingredient: {
      backgroundColor: C.white,
      borderRadius: R.sm,
      padding: S.md,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: C.line,
    },
    nrow: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line, paddingTop: S.xs },
  });
