import { router } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';
import type { LabelScanResultDto } from '@nutrialert/shared';
import { api, errorMessage } from '@/lib/api';
import { scanStore } from '@/lib/scan-store';
import { useI18n } from '@/lib/i18n';
import { useTheme } from '@/components/theme';
import { Button, Field, Screen, Small } from '@/components/ui';

export default function ManualLabel() {
  const { C, T } = useTheme();
  const { t, lang } = useI18n();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await api<LabelScanResultDto>('/scans/label-text', { body: { text, lang } });
      scanStore.set({ label: res, photoUri: null });
      router.replace('/scan/label');
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen edges={[]}>
      <Small>{t('scan.manualHint')}</Small>
      <Field
        label={t('scan.ingredients')}
        value={text}
        onChangeText={setText}
        multiline
        numberOfLines={10}
        textAlignVertical="top"
        style={{ minHeight: 220, paddingTop: 12 }}
        placeholder={'Product name\nIngredients: maize meal, sugar, salt…\nEnergy 1500 kJ, Sugars 12 g…'}
      />
      {error && <Text style={[T.small, { color: C.danger }]}>{error}</Text>}
      <Button
        title={t('scan.analyse')}
        icon="document-text-outline"
        disabled={text.trim().length < 3}
        loading={busy}
        onPress={submit}
      />
    </Screen>
  );
}
