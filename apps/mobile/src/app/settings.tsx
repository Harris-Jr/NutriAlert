import { useState, type ReactNode } from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Text, View, Switch } from 'react-native';
import { Screen, Chip, Row, H, Small, Button, type IconName, Segmented } from '@/components/ui';
import { useTheme } from '@/components/theme';
import { useI18n } from '@/lib/i18n';
import { useAuth } from '@/lib/auth';
import { Interests } from '@/components/Intro';
import { api, errorMessage } from '@/lib/api';
import { scanStore, useScanStore } from '@/lib/scan-store';
import { useDefaultScan } from '@/lib/default-scan';
import { enablePush, pushSupported } from '@/lib/push';
import type { AuthUser } from '@nutrialert/shared';
import { Appear, PressableScale } from '@/components/motion';

export default function Settings() {
  const { C, T, mode, setMode } = useTheme(),
    { t, lang, languages, setLang, languageName } = useI18n(),
    { user, setUser } = useAuth();
  const [opened, open] = useState('');
  const [busy, lock] = useState(false);
  const [error, report] = useState('');
  const [registered, register] = useState(false);
  const { preferred, save } = useDefaultScan();
  const { food, label } = useScanStore();
  async function run(action: () => Promise<void>) {
    if (busy) return;
    lock(true);
    report('');
    try {
      await action();
    } catch (e) {
      report(errorMessage(e));
    } finally {
      lock(false);
    }
  }
  async function patch(body: Partial<AuthUser>) {
    if (user) setUser(await api<AuthUser>('/me', { method: 'PATCH', body }));
  }
  function section(icon: IconName, title: string, value: string, children: ReactNode) {
    const active = opened === icon;
    return (
      <View style={{ borderTopWidth: 1, borderColor: C.line }}>
        <PressableScale
          accessibilityRole="button"
          accessibilityState={{ expanded: active }}
          onPress={() => open(active ? '' : icon)}
          style={{ flexDirection: 'row', gap: 10, alignItems: 'center', minHeight: 52, paddingTop: 10 }}
        >
          <Ionicons name={icon} size={21} color={C.leaf} />
          <Text style={[T.body, { flex: 1 }]}>{title}</Text>
          <Small>{value}</Small>
          <Ionicons name={active ? 'chevron-up' : 'chevron-down'} size={18} color={C.muted} />
        </PressableScale>
        {active && (
          <Appear style={{ gap: 15, paddingVertical: 12 }}>
            {children}
          </Appear>
        )}
      </View>
    );
  }
  return (
    <Screen edges={['bottom']}>
      <PressableScale
        accessibilityRole="button"
        onPress={() => router.push('/profile')}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingBottom: 10 }}
      >
        <Ionicons name="person-circle-outline" color={C.leaf} size={45} />
        <View style={{ flex: 1 }}>
          <H level="heading">{t('nav.profile')}</H>
          <Small>{user?.name || user?.email || user?.phone || t('profile.signIn')}</Small>
        </View>
        <Ionicons name="chevron-forward" size={18} color={C.muted} />
      </PressableScale>
      <H level="heading">{t('nav.appearance')}</H>
      <Segmented
        value={mode}
        onChange={setMode}
        options={(['system', 'dark', 'light'] as const).map((m) => ({ value: m, label: t(`nav.${m}`) }))}
      />
      <H level="heading" style={{ marginTop: 10 }}>
        {t('settings.general')}
      </H>
      {section(
        'language-outline',
        t('profile.language'),
        languageName(lang),
        <Row style={{ flexWrap: 'wrap' }}>
          {languages.map((l) => (
            <Chip
              key={l.code}
              label={l.nativeName}
              selected={lang === l.code}
              onPress={() =>
                run(async () => {
                  await patch({ preferredLanguage: l.code });
                  await setLang(l.code);
                })
              }
            />
          ))}
        </Row>,
      )}
      {section(
        'scan-outline',
        t('settings.scan'),
        t(`nav.${preferred}`),
        <Row>
          {(['meal', 'label'] as const).map((k) => (
            <Chip key={k} label={t(`nav.${k}`)} selected={preferred === k} onPress={() => run(() => save(k))} />
          ))}
        </Row>,
      )}
      {section('school-outline', t('settings.learning'), '', <Interests compact />)}
      {section(
        'shield-checkmark-outline',
        t('settings.data'),
        '',
        <>
          <Small>{t('settings.photos')}</Small>
          {user ? (
            (['consentStorePhotos', 'alertsOptIn'] as const).map((key) => {
              const title = t(key === 'alertsOptIn' ? 'profile.pushAlerts' : 'profile.savePhotos');
              return (
                <Row key={key}>
                  <Text style={[T.body, { flex: 1 }]}>{title}</Text>
                  <Switch
                    accessibilityLabel={title}
                    value={user[key]}
                    disabled={busy}
                    onValueChange={(v) => run(() => patch({ [key]: v }))}
                    trackColor={{ true: C.leaf, false: C.line }}
                  />
                </Row>
              );
            })
          ) : (
            <Small>{t('settings.account')}</Small>
          )}
          {registered ? (
            <Small>{t('settings.enabled')}</Small>
          ) : pushSupported() && user?.alertsOptIn !== false ? (
            <Button
              title={t('settings.device')}
              variant="secondary"
              loading={busy}
              onPress={() =>
                run(async () => {
                  if (!(await enablePush())) throw Error(t('nav.pushError'));
                  register(true);
                })
              }
            />
          ) : null}
          {food || label ? (
            <Button
              title={t('settings.clear')}
              variant="secondary"
              onPress={() => scanStore.set({ food: null, label: null, photoUri: null })}
            />
          ) : (
            <Small>{t('settings.empty')}</Small>
          )}
        </>,
      )}
      {!!error && <Small style={{ color: C.danger }}>{error}</Small>}
      <PressableScale
        accessibilityRole="button"
        onPress={() => router.push('/health-worker')}
        style={{
          flexDirection: 'row',
          gap: 10,
          alignItems: 'center',
          borderTopWidth: 1,
          borderColor: C.line,
          minHeight: 60,
        }}
      >
        <Ionicons name="medkit-outline" color={C.leaf} size={21} />
        <Text style={[T.body, { flex: 1 }]}>{t('clinical.row')}</Text>
        <Ionicons name="chevron-forward" size={18} color={C.muted} />
      </PressableScale>
      <PressableScale
        accessibilityRole="button"
        onPress={() => router.push('/about')}
        style={{
          flexDirection: 'row',
          gap: 10,
          alignItems: 'center',
          borderTopWidth: 1,
          borderColor: C.line,
          minHeight: 60,
        }}
      >
        <Ionicons name="help-circle-outline" color={C.leaf} size={21} />
        <Text style={[T.body, { flex: 1 }]}>{t('settings.help')}</Text>
        <Ionicons name="chevron-forward" size={18} color={C.muted} />
      </PressableScale>
    </Screen>
  );
}
