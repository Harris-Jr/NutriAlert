import Ionicons from '@expo/vector-icons/Ionicons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import {useDefaultScan} from '@/lib/default-scan';
import { router, useIsFocused } from 'expo-router';
import { useState, useRef, useEffect } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { FoodScanResultDto, LabelScanResultDto } from '@nutrialert/shared';
import { api, errorMessage } from '@/lib/api';
import { preparePhoto, getPhoto, photoForm } from '@/lib/image';
import { scanStore } from '@/lib/scan-store';
import { useI18n } from '@/lib/i18n';
import { useTheme } from '@/components/theme';
import { Button, Card, H, Row, Screen, Segmented, Small } from '@/components/ui';
import { Appear, haptic, PressableScale } from '@/components/motion';

type Kind = 'label' | 'meal';

export default function ScanHome() {
  const { C, T } = useTheme();
  const { t } = useI18n();
  const {preferred}=useDefaultScan();
  const [kind, setKind] = useState<Kind>(preferred);
  useEffect(()=>setKind(preferred),[preferred]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const camera = useRef<CameraView>(null);
  const [permission, ask] = useCameraPermissions();
  const [live, setLive] = useState(false);
  const [ready, setReady] = useState(false);
  const focused = useIsFocused();
  useEffect(() => {
    if (!focused) {
      setLive(false);
      setReady(false);
    }
  }, [focused]);
  function stop() {
    setLive(false);
    setReady(false);
  }
  function fail() {
    stop();
    setError(t('nav.cameraError'));
  }
  async function open() {
    setError(null);
    try {
      if (permission?.granted || (await ask()).granted) setLive(true);
      else fail();
    } catch {
      fail();
    }
  }
  const run = async (source: 'camera' | 'library' | 'live') => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      let photo;
      if (source === 'live') {
        const capture = await camera.current?.takePictureAsync({ quality: 0.85 });
        stop();
        if (!capture) {
          fail();
          return;
        }
        photo = await preparePhoto(capture);
      } else {
        stop();
        photo = await getPhoto(source);
      }
      if (!photo) return;

      const form = await photoForm(photo.uri);
      if (kind === 'label') {
        const res = await api<LabelScanResultDto>('/scans/label', { form });
        scanStore.set({ label: res, photoUri: photo.uri });
        router.push('/scan/label');
      } else {
        const res = await api<FoodScanResultDto>('/scans/food', { form });
        scanStore.set({ food: res, photoUri: photo.uri });
        router.push('/scan/meal');
      }
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen edges={[]}>
      <H level="display">{t('scan.title')}</H>
      <Segmented
        disabled={busy}
        value={kind}
        onChange={(k) => {
          setKind(k);
          setError(null);
        }}
        options={[
          { value: 'meal', label: t('nav.meal') },
          { value: 'label', label: t('nav.label') },
        ]}
      />
      {live && focused ? (
        <Appear kind="fade" style={{ gap: 12 }}>
          <View
            style={{
              width: '100%',
              aspectRatio: 1,
              backgroundColor: '#101714',
              overflow: 'hidden',
              borderRadius: 24,
            }}
          >
            <CameraView
              ref={camera}
              style={{ flex: 1 }}
              facing="back"
              onCameraReady={() => setReady(true)}
              onMountError={fail}
            />
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                inset: 28,
                borderWidth: 2,
                borderColor: '#ffffffbb',
                borderRadius: 18,
              }}
            />
          </View>
          <Row style={{ justifyContent: 'space-evenly' }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('common.cancel')}
              style={{ padding: 12 }}
              onPress={stop}
            >
              <Ionicons name="close" size={26} color={C.ink} />
            </Pressable>
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel={t('scan.takePhoto')}
              disabled={!ready || busy}
              scaleTo={0.9}
              onPressIn={haptic.tap}
              onPress={() => run('live')}
              style={{
                borderRadius: 48,
                padding: 4,
                borderWidth: 2,
                borderColor: C.leaf,
                opacity: ready ? 1 : 0.5,
              }}
            >
              <View style={{ backgroundColor: C.leaf, width: 52, height: 52, borderRadius: 28 }} />
            </PressableScale>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('scan.choosePhoto')}
              style={{ padding: 12 }}
              onPress={() => run('library')}
            >
              <Ionicons name="images-outline" size={26} color={C.ink} />
            </Pressable>
          </Row>
        </Appear>
      ) : (
        <>
          <Card tone="leaf" style={{ paddingVertical: 25 }}>
            {/* Keyed so the copy cross-fades when the mode changes, instead of snapping. */}
            <Appear key={kind} kind="fade" style={{ alignItems: 'center', gap: 16 }}>
              <Ionicons name={kind === 'meal' ? 'restaurant-outline' : 'barcode-outline'} size={50} color={C.leaf} />
              <H level="heading">{t(kind === 'label' ? 'scan.label' : 'scan.meal')}</H>
              <Small>{t(kind === 'label' ? 'scan.tipsLabel' : 'scan.tipsMeal')}</Small>
            </Appear>
          </Card>
          <Button
            title={busy ? t('scan.analysing') : t('nav.camera')}
            icon="camera"
            loading={busy}
            onPress={open}
          />
          <Button
            title={t('scan.choosePhoto')}
            icon="images-outline"
            variant="secondary"
            disabled={busy}
            onPress={() => run('library')}
          />
          {error && <Button title={t('scan.takePhoto')} variant="ghost" onPress={() => run('camera')} />}
        </>
      )}
      {kind === 'label' && (
        <Button
          title={t('scan.manual')}
          icon="create-outline"
          variant="ghost"
          disabled={busy}
          onPress={() => router.push('/scan/manual')}
        />
      )}

      {error && (
        <Appear>
          <Card tone="danger">
            <Text style={[T.small, { color: C.danger }]}>{error}</Text>
          </Card>
        </Appear>
      )}

      <Row style={{ alignItems: 'flex-start' }}>
        <Ionicons name="lock-closed-outline" size={16} color={C.muted} />
        <Small style={{ flex: 1 }}>{t('scan.privacyNote')}</Small>
      </Row>
    </Screen>
  );
}
