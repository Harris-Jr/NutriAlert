import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { FEATURES, type AuthTokens } from '@nutrialert/shared';
import { api, ApiError, errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { S, useTheme, font } from '@/components/theme';
import { Button, Card, Chip, Field, H, Row, Screen, Small } from '@/components/ui';
import { BrandLogo } from '@/components/BrandLogo';

type Method = 'phone' | 'email';
type Step = 'enter' | 'code' | 'register' | 'forgot' | 'reset';

export default function AuthScreen() {
  const { C, T } = useTheme();
  const { t, lang } = useI18n();
  const { signIn } = useAuth();
  const [method, setMethod] = useState<Method>(FEATURES.phoneSignIn ? 'phone' : 'email');
  const [step, setStep] = useState<Step>('enter');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      if (e instanceof ApiError && (e.body as { code?: string })?.code === 'EMAIL_NOT_VERIFIED') {
        await api('/auth/email/resend', { body: { email } }).catch(() => undefined);
        setStep('code');
        setInfo(t('auth.codeSent', { target: email }));
      } else {
        setError(errorMessage(e));
      }
    } finally {
      setBusy(false);
    }
  };

  const finish = async (tokens: AuthTokens) => {
    await signIn(tokens);
    router.back();
  };

  const reset = (m: Method) => {
    setMethod(m);
    setStep('enter');
    setError(null);
    setInfo(null);
    setCode('');
  };

  return (
    <Screen edges={['bottom']}>
      <BrandLogo variant="horizontal" width={168} style={{ alignSelf: 'center', marginVertical: 8 }} />
      {/* Phone sign-in returns when FEATURES.phoneSignIn is switched on (needs an SMS provider). */}
      {FEATURES.phoneSignIn && (
        <Row>
          <Chip label={t('auth.phone')} selected={method === 'phone'} onPress={() => reset('phone')} />
          <Chip label={t('auth.email')} selected={method === 'email'} onPress={() => reset('email')} />
        </Row>
      )}

      {method === 'phone' && step === 'enter' && (
        <>
          <Field
            label={t('auth.phoneNumber')}
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
            autoComplete="tel"
            placeholder="097 123 4567"
          />
          <Button
            title={t('auth.sendCode')}
            loading={busy}
            disabled={phone.replace(/\D/g, '').length < 9}
            onPress={() =>
              run(async () => {
                await api('/auth/phone/request', { body: { phone } });
                setInfo(t('auth.codeSent', { target: phone }));
                setStep('code');
              })
            }
          />
        </>
      )}

      {method === 'phone' && step === 'code' && (
        <>
          {info && <Small>{info}</Small>}
          <Field
            label={t('auth.code')}
            value={code}
            onChangeText={setCode}
            keyboardType="number-pad"
            autoComplete="one-time-code"
            maxLength={6}
          />
          <Field label={t('auth.name')} value={name} onChangeText={setName} autoComplete="name" />
          <Button
            title={t('auth.verify')}
            loading={busy}
            disabled={code.length !== 6}
            onPress={() =>
              run(async () =>
                finish(
                  await api<AuthTokens>('/auth/phone/verify', {
                    body: { phone, code, name: name || undefined, preferredLanguage: lang },
                  }),
                ),
              )
            }
          />
          <Button title={t('common.back')} variant="ghost" onPress={() => setStep('enter')} />
        </>
      )}

      {method === 'email' && (step === 'enter' || step === 'register') && (
        <>
          {step === 'register' && (
            <Field label={t('auth.fullName')} value={name} onChangeText={setName} autoComplete="name" />
          )}
          <Field
            label={t('auth.emailAddress')}
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
          />
          <Field
            label={t('auth.password')}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete={step === 'register' ? 'new-password' : 'current-password'}
          />
          {step === 'enter' ? (
            <>
              <Button
                title={t('auth.signIn')}
                loading={busy}
                disabled={!email || !password}
                onPress={() =>
                  run(async () => finish(await api<AuthTokens>('/auth/login', { body: { email, password } })))
                }
              />
              <Row style={{ justifyContent: 'space-between' }}>
                <TextLink label={t('auth.noAccount')} onPress={() => setStep('register')} />
                <TextLink label={t('auth.forgot')} onPress={() => setStep('forgot')} />
              </Row>
            </>
          ) : (
            <>
              <Button
                title={t('auth.createAccount')}
                loading={busy}
                disabled={!email || password.length < 8 || !name}
                onPress={() =>
                  run(async () => {
                    await api('/auth/register', { body: { name, email, password, preferredLanguage: lang } });
                    setInfo(t('auth.codeSent', { target: email }));
                    setStep('code');
                  })
                }
              />
              <TextLink label={t('auth.haveAccount')} onPress={() => setStep('enter')} />
            </>
          )}
        </>
      )}

      {method === 'email' && step === 'code' && (
        <>
          {info && <Small>{info}</Small>}
          <Field
            label={t('auth.code')}
            value={code}
            onChangeText={setCode}
            keyboardType="number-pad"
            autoComplete="one-time-code"
            maxLength={6}
          />
          <Button
            title={t('auth.verify')}
            loading={busy}
            disabled={code.length !== 6}
            onPress={() =>
              run(async () => finish(await api<AuthTokens>('/auth/email/verify', { body: { email, code } })))
            }
          />
        </>
      )}

      {method === 'email' && step === 'forgot' && (
        <>
          <H level="heading">{t('auth.resetTitle')}</H>
          <Field
            label={t('auth.emailAddress')}
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
          />
          <Button
            title={t('auth.sendCode')}
            loading={busy}
            disabled={!email}
            onPress={() =>
              run(async () => {
                await api('/auth/password/forgot', { body: { email } });
                setInfo(t('auth.codeSent', { target: email }));
                setStep('reset');
              })
            }
          />
          <TextLink label={t('common.back')} onPress={() => setStep('enter')} />
        </>
      )}

      {method === 'email' && step === 'reset' && (
        <>
          {info && <Small>{info}</Small>}
          <Field
            label={t('auth.code')}
            value={code}
            onChangeText={setCode}
            keyboardType="number-pad"
            maxLength={6}
          />
          <Field
            label={t('auth.newPassword')}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete="new-password"
          />
          <Button
            title={t('common.save')}
            loading={busy}
            disabled={code.length !== 6 || password.length < 8}
            onPress={() =>
              run(async () => {
                await api('/auth/password/reset', { body: { email, code, password } });
                finish(await api<AuthTokens>('/auth/login', { body: { email, password } }));
              })
            }
          />
        </>
      )}

      {error && (
        <Card tone="danger">
          <Text style={[T.small, { color: C.danger }]}>{error}</Text>
        </Card>
      )}
      <View style={{ marginTop: S.md }}>
        <Small>{t('auth.consent')}</Small>
      </View>
    </Screen>
  );
}

function TextLink({ label, onPress }: { label: string; onPress: () => void }) {
  const { C, T } = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="link" hitSlop={8}>
      <Text style={[T.small, { color: C.leaf, ...font('700') }]}>{label}</Text>
    </Pressable>
  );
}
