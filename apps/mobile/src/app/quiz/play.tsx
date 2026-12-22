import Ionicons from '@expo/vector-icons/Ionicons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import type { AnswerResultDto, QuizResultDto, QuizStartDto } from '@nutrialert/shared';
import { api, errorMessage } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { R, S, useTheme, type Palette } from '@/components/theme';
import { Button, Card, Empty, ErrorView, FallbackNotice, H, Loading, Row, Screen, Small } from '@/components/ui';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';
import { Appear, haptic, PressableScale, SPRING } from '@/components/motion';

/** Progress fills with a spring from wherever it is (scaleX, so it never triggers layout). */
function Progress({ value, style, fillStyle }: { value: number; style: object; fillStyle: object }) {
  const v = useSharedValue(value);
  useEffect(() => {
    v.value = withSpring(value, SPRING.ui);
  }, [value, v]);
  const fill = useAnimatedStyle(() => ({ transform: [{ scaleX: Math.max(0.0001, v.value) }] }));
  return (
    <View style={style} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(value * 100) }}>
      <Animated.View style={[fillStyle, { width: '100%', transformOrigin: 'left' }, fill]} />
    </View>
  );
}

/** Result count-up: a rare, earned moment, so a little delight is fine. Skipped with Reduce Motion. */
function CountUp({ to, style }: { to: number; style: object }) {
  const reduce = useReducedMotion();
  const [n, setN] = useState(reduce ? to : 0);
  useEffect(() => {
    if (reduce) return setN(to);
    let frame = 0;
    const start = Date.now();
    const tick = () => {
      const p = Math.min(1, (Date.now() - start) / 700);
      setN(Math.round(to * (1 - Math.pow(1 - p, 3))));
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [to, reduce]);
  return <Text style={[style, { fontVariant: ['tabular-nums'] }]}>{n}%</Text>;
}

export default function QuizPlay() {
  const { C, T } = useTheme();
  const styles = makeStyles(C);
  const params = useLocalSearchParams<{ categoryId?: string; difficulty?: string; mode?: string }>();
  const { t, lang } = useI18n();
  const qc = useQueryClient();
  const start = useQuery({
    queryKey: ['quiz-start', params, lang],
    queryFn: () =>
      api<QuizStartDto>('/quiz/start', {
        body: {
          categoryId: params.categoryId,
          difficulty: params.difficulty,
          mode: params.mode ?? 'PRACTICE',
          count: 10,
          lang,
        },
      }),
    gcTime: 0,
    staleTime: Infinity,
    retry: false,
  });

  const [index, setIndex] = useState(0);
  const [chosen, setChosen] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<(AnswerResultDto & { timedOut?: boolean }) | null>(null);
  const [result, setResult] = useState<QuizResultDto | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const quiz = start.data;
  const question = quiz?.questions[index];

  const answer = useMutation({
    mutationFn: (optionId: string | null) =>
      api<AnswerResultDto>(`/quiz/attempts/${quiz!.attemptId}/answer`, {
        body: { questionId: question!.id, optionId },
      }),
    onSuccess: (res, optionId) => {
      // Haptic and visual result land on the same frame.
      if (res.correct) haptic.success();
      else haptic.warning();
      setFeedback({ ...res, timedOut: optionId === null });
    },
  });
  const complete = useMutation({
    mutationFn: () => api<QuizResultDto>(`/quiz/attempts/${quiz!.attemptId}/complete`, { method: 'POST' }),
    onSuccess: (r) => {
      setResult(r);
      void qc.invalidateQueries({ queryKey: ['progress'] });
    },
  });

  // Timed challenge countdown
  useEffect(() => {
    if (!quiz?.secondsPerQuestion || feedback || !question) return;
    setSecondsLeft(quiz.secondsPerQuestion);
    timer.current = setInterval(() => {
      setSecondsLeft((s) => {
        if (s === null) return s;
        if (s <= 1) {
          clearInterval(timer.current!);
          answer.mutate(null);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(timer.current!);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quiz?.attemptId, index, feedback]);

  const choose = (optionId: string) => {
    if (feedback || answer.isPending) return;
    clearInterval(timer.current!);
    setChosen(optionId);
    answer.mutate(optionId);
  };

  const next = () => {
    if (index + 1 >= (quiz?.questions.length ?? 0)) return complete.mutate();
    setIndex((i) => i + 1);
    setChosen(null);
    setFeedback(null);
  };

  if (start.isLoading) return <Loading />;
  if (start.error) {
    const msg = errorMessage(start.error);
    return /no questions/i.test(msg) ? (
      <Screen edges={[]}>
        <Empty icon="help-circle-outline" message={t('quiz.noQuestions')} />
        <Button title={t('common.back')} variant="secondary" onPress={() => router.back()} />
      </Screen>
    ) : (
      <ErrorView message={msg} onRetry={() => start.refetch()} />
    );
  }
  if (!quiz || !question) return <Empty icon="help-circle-outline" message={t('quiz.noQuestions')} />;

  if (result) {
    return (
      <Screen edges={[]}>
        <View style={styles.score}>
          <CountUp to={result.percent} style={styles.scoreBig} />
          <H style={{ textAlign: 'center' }}>{t('quiz.score', { score: result.score, total: result.total })}</H>
        </View>
        <Text style={T.heading}>{t('quiz.review')}</Text>
        {result.review.map((r) => (
          <Card key={r.questionId} tone={r.correct ? 'leaf' : 'maize'}>
            <Row>
              <Ionicons
                name={r.correct ? 'checkmark-circle' : 'close-circle'}
                size={20}
                color={r.correct ? C.leaf : C.warning}
              />
              <Text style={[T.heading, { flex: 1, fontSize: 15 }]}>{r.prompt}</Text>
            </Row>
            <Small>{r.explanation}</Small>
          </Card>
        ))}
        <Button
          title={t('quiz.again')}
          icon="refresh"
          onPress={() => router.replace({ pathname: '/quiz/play', params })}
        />
        <Button title={t('common.done')} variant="ghost" onPress={() => router.back()} />
      </Screen>
    );
  }

  const total = quiz.questions.length;
  return (
    <Screen edges={[]}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Small>{t('quiz.questionOf', { n: index + 1, total })}</Small>
        {secondsLeft !== null && quiz.secondsPerQuestion ? (
          <Row gap={4}>
            <Ionicons name="timer-outline" size={18} color={secondsLeft <= 5 ? C.danger : C.inkSoft} />
            <Text style={[T.heading, { color: secondsLeft <= 5 ? C.danger : C.ink }]}>{secondsLeft}s</Text>
          </Row>
        ) : null}
      </Row>
      <Progress value={(index + (feedback ? 1 : 0)) / total} style={styles.track} fillStyle={styles.fill} />

      {/* A new question cross-fades in; no sliding for something seen ten times a round. */}
      <Appear key={question.id} kind="fade" style={{ gap: S.lg }}>
      <FallbackNotice fallback={question.fallback} />
      <H>{question.prompt}</H>

      <View style={{ gap: S.sm }} accessibilityRole="radiogroup">
        {question.options.map((o) => {
          const isCorrect = feedback?.correctOptionId === o.id;
          const isWrongPick = feedback && chosen === o.id && !isCorrect;
          return (
            <PressableScale
              key={o.id}
              onPress={() => choose(o.id)}
              disabled={!!feedback || answer.isPending}
              scaleTo={0.98}
              accessibilityRole="radio"
              accessibilityState={{ checked: chosen === o.id, disabled: !!feedback }}
              hoverStyle={!feedback ? { borderColor: C.leaf } : undefined}
              style={[
                styles.option,
                chosen === o.id && !feedback && { borderColor: C.leaf },
                isCorrect && { borderColor: C.leaf, backgroundColor: C.leafSoft },
                isWrongPick && { borderColor: C.danger, backgroundColor: C.dangerSoft },
              ]}
            >
              <Text style={[T.body, { flex: 1, fontWeight: '600' }]}>{o.text}</Text>
              {isCorrect && <Ionicons name="checkmark-circle" size={22} color={C.leaf} />}
              {isWrongPick && <Ionicons name="close-circle" size={22} color={C.danger} />}
              {answer.isPending && chosen === o.id && <Ionicons name="ellipsis-horizontal" size={22} color={C.muted} />}
            </PressableScale>
          );
        })}
      </View>
      </Appear>

      {answer.error && <ErrorView message={errorMessage(answer.error)} />}

      {feedback && (
        <Appear>
        <Card tone={feedback.correct ? 'leaf' : 'maize'}>
          <Text style={[T.heading, { color: feedback.correct ? C.leafDark : C.ink }]}>
            {feedback.timedOut ? t('quiz.timeUp') : feedback.correct ? t('quiz.correct') : t('quiz.incorrect')}
          </Text>
          {feedback.feedback && <Text style={T.body}>{feedback.feedback}</Text>}
          <Text style={T.body}>{feedback.explanation}</Text>
          {feedback.source && (
            <Text style={[T.small,{color:C.leafDark,textDecorationLine:feedback.source.url?'underline':'none'}]}
              accessibilityRole={feedback.source.url?'link':undefined}
              onPress={feedback.source.url?.startsWith('https://')?()=>void Linking.openURL(feedback.source!.url!):undefined}>
              {t('common.sources')} · {feedback.source.title}
              {feedback.source.section ? `, ${feedback.source.section}` : ''}
            </Text>
          )}
        </Card>
        </Appear>
      )}

      {feedback && (
        <Button
          title={index + 1 >= total ? t('quiz.finish') : t('quiz.next')}
          icon={index + 1 >= total ? 'flag' : 'arrow-forward'}
          loading={complete.isPending}
          onPress={next}
        />
      )}
    </Screen>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    track: { height: 6, borderRadius: 3, backgroundColor: C.line, overflow: 'hidden' },
    fill: { height: 6, backgroundColor: C.maize },
    option: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: S.sm,
      minHeight: 56,
      padding: S.md,
      borderRadius: R.md,
      borderWidth: 2,
      borderColor: C.line,
      backgroundColor: C.white,
    },
    score: { alignItems: 'center', paddingVertical: S.xl, gap: S.sm },
    scoreBig: { fontSize: 64, fontWeight: '900', color: C.leaf, letterSpacing: -2 },
  });
