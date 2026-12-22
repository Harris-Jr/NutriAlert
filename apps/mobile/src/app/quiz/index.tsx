import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import type { CategoryDto, Difficulty, ProgressDto, QuizMode } from '@nutrialert/shared';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { useAuth } from '@/lib/auth';
import { S, useTheme } from '@/components/theme';
import { Button, Card, Chip, H, Row, Screen, Small, Stat } from '@/components/ui';

export default function QuizHome() {
  const { T } = useTheme();
  const { t, lang } = useI18n();
  const { user } = useAuth();
  const [categoryId, setCategoryId] = useState<string | undefined>();
  const [difficulty, setDifficulty] = useState<Difficulty | undefined>();
  const [mode, setMode] = useState<QuizMode>('PRACTICE');
  const cats = useQuery({ queryKey: ['categories', lang], queryFn: () => api<CategoryDto[]>('/categories') });
  const progress = useQuery({
    queryKey: ['progress', user?.id, lang],
    queryFn: () => api<ProgressDto>('/quiz/progress'),
    enabled: !!user,
  });
  const revise = progress.data?.byCategory.filter((c) => c.needsRevision) ?? [];

  const modes: [QuizMode, string][] = [
    ['PRACTICE', t('quiz.mode.practice')],
    ['TIMED', t('quiz.mode.timed')],
    ['TRUE_FALSE', t('quiz.mode.truefalse')],
  ];
  const levels: [Difficulty | undefined, string][] = [
    [undefined, t('quiz.any')],
    ['EASY', t('quiz.easy')],
    ['MEDIUM', t('quiz.medium')],
    ['HARD', t('quiz.hard')],
  ];

  return (
    <Screen edges={['bottom']}>
      <View style={{ gap: S.xs }}>
        <H level="display">{t('quiz.title')}</H>
        <Small>{t('quiz.subtitle')}</Small>
      </View>

      {revise.length > 0 && (
        <Card tone="maize">
          <Text style={T.heading}>{t('quiz.revise')}</Text>
          <Row style={{ flexWrap: 'wrap' }}>
            {revise.map((r) => (
              <Chip
                key={r.categoryId}
                label={`${r.name} · ${r.percent}%`}
                onPress={() => setCategoryId(r.categoryId)}
                selected={categoryId === r.categoryId}
              />
            ))}
          </Row>
        </Card>
      )}

      <Section title={t('quiz.mode')}>
        {modes.map(([m, label]) => (
          <Chip key={m} label={label} selected={mode === m} onPress={() => setMode(m)} />
        ))}
      </Section>

      <Section title={t('quiz.topic')}>
        <Chip label={t('quiz.allTopics')} selected={!categoryId} onPress={() => setCategoryId(undefined)} />
        {cats.data
          ?.filter((c) => c.questionCount > 0)
          .map((c) => (
            <Chip key={c.id} label={c.name} selected={categoryId === c.id} onPress={() => setCategoryId(c.id)} />
          ))}
      </Section>

      <Section title={t('quiz.difficulty')}>
        {levels.map(([d, label]) => (
          <Chip key={label} label={label} selected={difficulty === d} onPress={() => setDifficulty(d)} />
        ))}
      </Section>

      <Button
        title={t('quiz.start')}
        icon="play"
        onPress={() =>
          router.push({
            pathname: '/quiz/play',
            params: { mode, ...(categoryId ? { categoryId } : {}), ...(difficulty ? { difficulty } : {}) },
          })
        }
      />
      {!user && <Small style={{ textAlign: 'center' }}>{t('common.signInToSave')}</Small>}

      {progress.data && progress.data.totals.attempts > 0 && (
        <Card>
          <Text style={T.heading}>{t('profile.progress')}</Text>
          <Row gap={S.xl}>
            <Stat value={String(progress.data.totals.attempts)} label={t('profile.quizzes')} />
            <Stat value={`${progress.data.totals.percent}%`} label={t('profile.accuracy')} />
          </Row>
        </Card>
      )}
    </Screen>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const { T } = useTheme();
  return (
    <View style={{ gap: S.sm }}>
      <Text style={T.heading}>{title}</Text>
      <Row style={{ flexWrap: 'wrap' }}>{children}</Row>
    </View>
  );
}
