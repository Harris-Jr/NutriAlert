import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { CLINICAL_PROFESSIONS, CLINICAL_REGULATORS, type ClinicalStatusDto } from '@nutrialert/shared';
import { api, errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { SuccessTick } from '@/components/motion-kit';
import { S, font, useTheme } from '@/components/theme';
import { Button, Card, Chip, Disclaimer, ErrorView, Field, H, Loading, Row, Screen, Small } from '@/components/ui';

type Profession = (typeof CLINICAL_PROFESSIONS)[number];
type Regulator = (typeof CLINICAL_REGULATORS)[number];

export default function HealthWorkerScreen() {
  const { C, T } = useTheme();
  const { t } = useI18n();
  const { user } = useAuth();
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ['clinical-status', user?.id],
    queryFn: () => api<ClinicalStatusDto>('/clinical/status'),
    enabled: !!user,
  });
  const set = (s: ClinicalStatusDto) => qc.setQueryData(['clinical-status', user?.id], s);
  const withdraw = useMutation({ mutationFn: () => api<ClinicalStatusDto>('/clinical/apply', { method: 'DELETE' }), onSuccess: set });

  const intro = (
    <>
      <Text style={T.reading}>{t('clinical.intro')}</Text>
      <Small>{t('clinical.who')}</Small>
    </>
  );
  if (!user) {
    return (
      <Screen edges={[]}>
        {intro}
        <Small>{t('clinical.signIn')}</Small>
        <Button title={t('profile.signIn')} onPress={() => router.push('/auth')} />
      </Screen>
    );
  }
  if (q.isLoading) return <Loading />;
  if (q.error || !q.data) return <ErrorView message={errorMessage(q.error)} onRetry={() => q.refetch()} />;
  const s = q.data;
  const date = s.validUntil ? new Date(s.validUntil).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Lusaka' }) : '';

  return (
    <Screen edges={[]}>
      {s.status === 'VERIFIED' ? (
        <Card tone="leaf">
          <Row>
            <SuccessTick size={30} color={C.leaf} onColor={C.onLeaf} />
            <H level="heading">{t('clinical.verified')}</H>
          </Row>
          <Text style={T.body}>{t('clinical.verifiedBody', { date })}</Text>
        </Card>
      ) : s.status === 'PENDING' ? (
        <>
          <Card tone="maize">
            <Row>
              <Ionicons name="time-outline" size={22} color={C.warning} />
              <H level="heading">{t('clinical.pending')}</H>
            </Row>
            <Text style={T.body}>{t('clinical.pendingBody')}</Text>
          </Card>
          <Button title={t('clinical.withdraw')} variant="ghost" onPress={() => withdraw.mutate()} loading={withdraw.isPending} />
        </>
      ) : (
        <>
          {intro}
          {(s.status === 'REJECTED' || s.status === 'REVOKED' || s.status === 'EXPIRED') && (
            <Card tone={s.status === 'EXPIRED' ? 'maize' : 'danger'}>
              <H level="heading">
                {t(s.status === 'REJECTED' ? 'clinical.rejected' : s.status === 'REVOKED' ? 'clinical.revoked' : 'clinical.expired')}
              </H>
              {s.reason ? <Text style={T.body}>{t('clinical.reason', { reason: s.reason })}</Text> : null}
              <Small>{s.status === 'EXPIRED' ? t('clinical.expiredBody') : t('clinical.applyAgain')}</Small>
            </Card>
          )}
          <ApplyForm onDone={set} />
        </>
      )}
      <Disclaimer text={t('clinical.notTreatment')} />
    </Screen>
  );
}

function ApplyForm({ onDone }: { onDone: (s: ClinicalStatusDto) => void }) {
  const { C, T } = useTheme();
  const { t } = useI18n();
  const [f, setF] = useState({ registeredName: '', registrationNumber: '', facility: '', district: '', licenceExpiresOn: '' });
  const [profession, setProfession] = useState<Profession | null>(null);
  const [regulator, setRegulator] = useState<Regulator | null>(null);
  const [consent, setConsent] = useState(false);
  const expiryOk = !f.licenceExpiresOn || /^\d{4}-\d{2}-\d{2}$/.test(f.licenceExpiresOn);
  const apply = useMutation({
    mutationFn: () =>
      api<ClinicalStatusDto>('/clinical/apply', {
        body: {
          ...f,
          district: f.district || null,
          licenceExpiresOn: f.licenceExpiresOn || null,
          profession,
          regulator,
          consent: true,
        },
      }),
    onSuccess: onDone,
  });
  const ready =
    f.registeredName.trim().length >= 3 &&
    f.registrationNumber.trim().length >= 3 &&
    f.facility.trim().length >= 3 &&
    !!profession &&
    !!regulator &&
    expiryOk &&
    consent;
  return (
    <View style={{ gap: S.lg }}>
      <Field label={t('clinical.registeredName')} value={f.registeredName} onChangeText={(v) => setF({ ...f, registeredName: v })} autoComplete="name" />
      <View style={{ gap: S.sm }}>
        <Text style={[T.small, font('600'), { color: C.ink }]}>{t('clinical.profession')}</Text>
        <Row style={{ flexWrap: 'wrap' }}>
          {CLINICAL_PROFESSIONS.map((p) => (
            <Chip key={p} label={t(`clinical.profession.${p}` as never)} selected={profession === p} onPress={() => setProfession(p)} />
          ))}
        </Row>
      </View>
      <View style={{ gap: S.sm }}>
        <Text style={[T.small, font('600'), { color: C.ink }]}>{t('clinical.regulator')}</Text>
        <Row style={{ flexWrap: 'wrap' }}>
          {CLINICAL_REGULATORS.map((r) => (
            <Chip key={r} label={t(`clinical.regulator.${r}` as never)} selected={regulator === r} onPress={() => setRegulator(r)} />
          ))}
        </Row>
      </View>
      <Field label={t('clinical.number')} value={f.registrationNumber} onChangeText={(v) => setF({ ...f, registrationNumber: v })} autoCapitalize="characters" />
      <Field label={t('clinical.facility')} value={f.facility} onChangeText={(v) => setF({ ...f, facility: v })} />
      <Field label={t('clinical.district')} value={f.district} onChangeText={(v) => setF({ ...f, district: v })} />
      <Field
        label={t('clinical.expiry')}
        value={f.licenceExpiresOn}
        onChangeText={(v) => setF({ ...f, licenceExpiresOn: v.trim() })}
        placeholder="2027-06-30"
        keyboardType="numbers-and-punctuation"
        error={expiryOk ? undefined : 'YYYY-MM-DD'}
      />
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: consent }}
        onPress={() => setConsent(!consent)}
        style={{ flexDirection: 'row', gap: S.md, alignItems: 'flex-start' }}
      >
        <Ionicons name={consent ? 'checkbox' : 'square-outline'} size={24} color={consent ? C.leaf : C.inkSoft} />
        <Text style={[T.small, { color: C.ink, flex: 1 }]}>{t('clinical.consent')}</Text>
      </Pressable>
      {apply.error ? <Small style={{ color: C.danger }}>{errorMessage(apply.error)}</Small> : null}
      <Button title={t('clinical.submit')} onPress={() => apply.mutate()} disabled={!ready} loading={apply.isPending} />
    </View>
  );
}
