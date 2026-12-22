import Ionicons from '@expo/vector-icons/Ionicons';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Alert, Platform, Share, StyleSheet, Text, View } from 'react-native';
import type { ProgressDto } from '@nutrialert/shared';
import { api, errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { R, S, useTheme, type Palette, font } from '@/components/theme';
import { Button, Card, H, Row, Screen, Small, Stat, Tag, type IconName } from '@/components/ui';
import { PressableScale } from '@/components/motion';

export default function ProfileScreen() {
  const { C, T } = useTheme();
  const styles = makeStyles(C);
  const { t, lang } = useI18n();
  const { user, signOut } = useAuth();
  const progress = useQuery({
    queryKey: ['progress', user?.id, lang],
    queryFn: () => api<ProgressDto>('/quiz/progress'),
    enabled: !!user,
  });
  const exportData = async () => {
    try {
      const data = await api<unknown>('/me/export');
      const json = JSON.stringify(data, null, 2);
      if (Platform.OS === 'web') {
        const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
        const a = document.createElement('a');
        a.href = url;
        a.download = 'nutrialert-my-data.json';
        a.click();
        URL.revokeObjectURL(url);
      } else {
        await Share.share({ message: json, title: 'NutriAlert data' });
      }
    } catch (e) {
      notify(errorMessage(e));
    }
  };

  const deleteAccount = () =>
    confirm(t('profile.deleteConfirm'), t('common.cancel'), t('profile.deleteAction'), async () => {
      try {
        await api('/me', { method: 'DELETE' });
        await signOut();
      } catch (e) {
        notify(errorMessage(e));
      }
    });

  return (
    <Screen edges={['bottom']}>
      <H level="display">{t('nav.profile')}</H>

      {user ? (
        <Card>
          <Row>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>
                {(user.name ?? user.email ?? user.phone ?? '?').slice(0, 1).toUpperCase()}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={T.heading}>{user.name ?? user.phone ?? user.email}</Text>
              <Small>{user.email ?? user.phone}</Small>
            </View>
            {user.role !== 'USER' && <Tag label={user.role} tone="zambezi" />}
          </Row>
        </Card>
      ) : (
        <Card tone="leaf">
          <Text style={T.body}>{t('profile.guest')}</Text>
          <Button title={t('profile.signIn')} icon="log-in-outline" onPress={() => router.push('/auth')} />
        </Card>
      )}

      {user && progress.data && (
        <Card>
          <Text style={T.heading}>{t('profile.progress')}</Text>
          <Row gap={S.xl} style={{ flexWrap: 'wrap' }}>
            <Stat value={String(progress.data.totals.attempts)} label={t('profile.quizzes')} />
            <Stat value={`${progress.data.totals.percent}%`} label={t('profile.accuracy')} />
            <Stat value={String(progress.data.articlesRead)} label={t('profile.guidesRead')} />
          </Row>
          {progress.data.byCategory.map((c) => (
            <View key={c.categoryId} style={{ gap: 4 }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Small style={{ color: C.ink, flex: 1 }}>{c.name}</Small>
                <Small>{c.percent}%</Small>
              </Row>
              <View style={styles.bar}>
                <View
                  style={[
                    styles.barFill,
                    { width: `${c.percent}%`, backgroundColor: c.needsRevision ? C.maize : C.leaf },
                  ]}
                />
              </View>
            </View>
          ))}
        </Card>
      )}

      <Card style={{ padding: 0, gap: 0 }}>
        <Link icon="library-outline" label={t('profile.about')} onPress={() => router.push('/about')} />
        {user && <Link icon="download-outline" label={t('profile.export')} onPress={exportData} />}
        {user && <Link icon="log-out-outline" label={t('profile.signOut')} onPress={signOut} />}
      </Card>

      {user && (
        <Button title={t('profile.delete')} icon="trash-outline" variant="danger" onPress={deleteAccount} />
      )}
    </Screen>
  );
}

function Link({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const { C, T } = useTheme();
  const styles = makeStyles(C);
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      style={styles.link}
      scaleTo={0.98}
    >
      <Ionicons name={icon} size={20} color={C.leaf} />
      <Text style={[T.body, { flex: 1 }]}>{label}</Text>
      <Ionicons name="chevron-forward" size={18} color={C.muted} />
    </PressableScale>
  );
}

function notify(message: string) {
  if (Platform.OS === 'web') window.alert(message);
  else Alert.alert('NutriAlert', message);
}

function confirm(message: string, cancel: string, yes: string, onYes: () => void) {
  if (Platform.OS === 'web') {
    if (window.confirm(message)) onYes();
  } else {
    Alert.alert('NutriAlert', message, [
      { text: cancel, style: 'cancel' },
      { text: yes, style: 'destructive', onPress: onYes },
    ]);
  }
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    avatar: {
      width: 48,
      height: 48,
      borderRadius: R.pill,
      backgroundColor: C.leaf,
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatarText: { color: C.onLeaf, ...font('800'), fontSize: 20 },
    bar: { height: 6, backgroundColor: C.line, borderRadius: 3, overflow: 'hidden' },
    barFill: { height: 6 },
    link: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: S.md,
      padding: S.lg,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: C.line,
    },
  });
