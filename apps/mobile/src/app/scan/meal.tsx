import Ionicons from '@expo/vector-icons/Ionicons';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import type { FoodMatch, FoodScanResultDto } from '@nutrialert/shared';
import { api } from '@/lib/api';
import { scanStore, useScanStore } from '@/lib/scan-store';
import { useI18n } from '@/lib/i18n';
import { R, S, useTheme, type Palette, font } from '@/components/theme';
import { Button, Card, Chip, Disclaimer, Empty, Row, Screen, Small, Tag } from '@/components/ui';
import { haptic, PressableScale } from '@/components/motion';

interface Line {
  key: string;
  detected: string;
  confidence: number;
  food: FoodMatch | null;
  grams: number;
  alternatives: FoodMatch[];
}

export default function MealResult() {
  const { C, T } = useTheme();
  const styles = makeStyles(C);
  const { food, photoUri } = useScanStore();
  const { t, lang } = useI18n();
  const [lines, setLines] = useState<Line[]>([]);
  const [result, setResult] = useState<FoodScanResultDto | null>(food);
  const [picking, setPicking] = useState<string | null>(null);

  useEffect(() => {
    if (!food) return;
    setResult(food);
    setLines(
      food.items.map((i, idx) => ({
        key: `${idx}`,
        detected: i.detectedName,
        confidence: i.confidence,
        food: i.match,
        grams: i.grams,
        alternatives: i.alternatives,
      })),
    );
  }, [food]);

  const recalc = useMutation({
    mutationFn: (ls: Line[]) =>
      api<FoodScanResultDto>('/scans/food/recalculate', {
        body: { lang, items: ls.filter((l) => l.food).map((l) => ({ foodId: l.food!.foodId, grams: l.grams })) },
      }),
    onSuccess: (r) => setResult((prev) => ({ ...r, notes: prev?.notes ?? r.notes })),
  });

  const update = (key: string, patch: Partial<Line>) => {
    const next = lines.map((l) => (l.key === key ? { ...l, ...patch } : l));
    setLines(next);
    if (next.some((l) => l.food)) recalc.mutate(next);
  };

  if (!food || !result) return <Empty icon="restaurant-outline" message={t('scan.mealHint')} />;
  if (food.status === 'UNCLEAR') {
    return (
      <Screen edges={[]}>
        <Empty icon="eye-off-outline" message={food.message ?? t('scan.unclear')} />
        <Button title={t('scan.retake')} icon="camera" onPress={() => router.back()} />
      </Screen>
    );
  }

  const kcalOf = (l: Line) => (l.food ? Math.round((l.food.kcalPer100g * l.grams) / 100) : null);
  const total = lines.reduce((s, l) => s + (kcalOf(l) ?? 0), 0);

  return (
    <Screen edges={[]}>
      {food.demo && (
        <Card tone="maize">
          <Small>{t('nav.sample')}</Small>
        </Card>
      )}
      {photoUri && (
        <Image source={photoUri} style={styles.photo} contentFit="cover" accessibilityIgnoresInvertColors />
      )}

      <Card tone="leaf" style={{ alignItems: 'center' }}>
        <Small>{t('scan.estimatedTotal')}</Small>
        <Text style={styles.total} accessibilityLabel={`${total} kilocalories`}>
          ~{total} <Text style={{ fontSize: 20 }}>kcal</Text>
        </Text>
        <Small>{t('scan.range', { low: result.rangeKcal.low, high: result.rangeKcal.high })}</Small>
      </Card>

      <Text style={T.heading}>{t('scan.adjust')}</Text>
      {lines.map((l) => (
        <Card key={l.key}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Text style={[T.heading, { flex: 1 }]}>{l.food?.name ?? l.detected}</Text>
            <Text style={[T.heading, { color: C.leaf }]}>{kcalOf(l) ?? '—'} kcal</Text>
          </Row>
          {l.confidence < 0.6 && <Tag label={t('scan.notSure')} tone="maize" icon="help-circle-outline" />}
          {!l.food && <Small>{t('scan.notInTable')}</Small>}

          {l.food && (
            <>
              <Row style={{ justifyContent: 'space-between' }}>
                <Stepper value={l.grams} onChange={(g) => update(l.key, { grams: g })} />
                <Small>{t('scan.grams', { g: l.grams })}</Small>
              </Row>
              {l.food.portionUnits.length > 0 && (
                <Row style={{ flexWrap: 'wrap' }}>
                  {l.food.portionUnits.map((u) => (
                    <Chip
                      key={u.label}
                      label={u.label}
                      selected={l.grams === u.grams}
                      onPress={() => update(l.key, { grams: u.grams })}
                    />
                  ))}
                </Row>
              )}
            </>
          )}

          <PressableScale onPress={() => setPicking(picking === l.key ? null : l.key)} accessibilityRole="button">
            <Text style={[T.small, { color: C.leaf, ...font('700') }]}>{t('scan.notThis')}</Text>
          </PressableScale>
          {picking === l.key && (
            <FoodPicker
              suggestions={l.alternatives}
              onPick={(f) => {
                setPicking(null);
                update(l.key, { food: f, grams: l.food ? l.grams : f.defaultPortionG });
              }}
            />
          )}
        </Card>
      ))}

      <Button
        title={t('scan.addFood')}
        icon="add"
        variant="secondary"
        onPress={() => {
          const key = `new-${Date.now()}`;
          setLines((ls) => [
            ...ls,
            { key, detected: t('scan.addFood'), confidence: 1, food: null, grams: 100, alternatives: [] },
          ]);
          setPicking(key);
        }}
      />

      {result.notes.map((n) => (
        <Row key={n} style={{ alignItems: 'flex-start' }}>
          <Ionicons name="information-circle-outline" size={16} color={C.inkSoft} />
          <Small style={{ flex: 1 }}>{n}</Small>
        </Row>
      ))}
      <Disclaimer text={t('disclaimer.foodEstimate')} />
      <Button
        title={t('scan.retake')}
        icon="camera"
        variant="ghost"
        onPress={() => {
          scanStore.set({ food: null });
          router.back();
        }}
      />
    </Screen>
  );
}

function Stepper({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const { C, T } = useTheme();
  const styles = makeStyles(C);
  const step = value >= 200 ? 50 : 10;
  return (
    <Row gap={S.xs}>
      <PressableScale
        style={styles.step}
        scaleTo={0.88}
        onPress={() => {
          haptic.select();
          onChange(Math.max(5, value - step));
        }}
        accessibilityLabel="Less"
      >
        <Ionicons name="remove" size={22} color={C.leaf} />
      </PressableScale>
      <Text style={[T.heading, { minWidth: 64, textAlign: 'center' }]}>{value} g</Text>
      <PressableScale
        style={styles.step}
        scaleTo={0.88}
        onPress={() => {
          haptic.select();
          onChange(Math.min(3000, value + step));
        }}
        accessibilityLabel="More"
      >
        <Ionicons name="add" size={22} color={C.leaf} />
      </PressableScale>
    </Row>
  );
}

function FoodPicker({ suggestions, onPick }: { suggestions: FoodMatch[]; onPick: (f: FoodMatch) => void }) {
  const { C, T } = useTheme();
  const styles = makeStyles(C);
  const { t, lang } = useI18n();
  const [q, setQ] = useState('');
  const search = useQuery({
    queryKey: ['foods', lang, q],
    queryFn: () => api<FoodMatch[]>('/foods', { query: { q } }),
    enabled: q.length >= 2,
  });
  const list = q.length >= 2 ? (search.data ?? []) : suggestions;
  return (
    <View style={{ gap: S.sm }}>
      <TextInput
        value={q}
        onChangeText={setQ}
        placeholder={t('scan.searchFood')}
        placeholderTextColor={C.muted}
        style={styles.search}
        accessibilityLabel={t('scan.searchFood')}
      />
      {list.map((f) => (
        <PressableScale key={f.foodId} onPress={() => onPick(f)} style={styles.pick} accessibilityRole="button">
          <Text style={[T.body, { flex: 1 }]}>{f.name}</Text>
          <Small>{f.kcalPer100g} kcal/100 g</Small>
        </PressableScale>
      ))}
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    photo: { width: '100%', aspectRatio: 4 / 3, borderRadius: R.md, backgroundColor: C.line },
    total: { fontSize: 44, ...font('900'), color: C.leafDark, letterSpacing: -1 },
    step: {
      width: 44,
      height: 44,
      borderRadius: R.pill,
      borderWidth: 1.5,
      borderColor: C.leaf,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: C.white,
    },
    search: {
      minHeight: 46,
      borderWidth: 1.5,
      borderColor: C.line,
      borderRadius: R.md,
      paddingHorizontal: S.md,
      fontSize: 16,
      backgroundColor: C.paper,
      color: C.ink,
    },
    pick: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: S.sm,
      paddingVertical: S.sm,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: C.line,
    },
  });
