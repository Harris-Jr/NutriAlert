import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import {
  TIMED_SECONDS_PER_QUESTION,
  type AnswerResultDto,
  type ProgressDto,
  type QuizQuestionDto,
  type QuizResultDto,
  type QuizStartDto,
} from '@nutrialert/shared';
import { PrismaService } from '../prisma/prisma.service.js';
import { langFilter, pick } from '../translations/pick.js';
import { shuffle } from '../common/util.js';
import { toSourceRef } from '../content/content.service.js';
import type { Difficulty, QuizMode } from '../generated/prisma/client.js';

@Injectable()
export class QuizService {
  constructor(private readonly prisma: PrismaService) {}

  private questionInclude(lang: string) {
    return {
      translations: langFilter(lang),
      options: { orderBy: { order: 'asc' as const }, include: { translations: langFilter(lang) } },
      source: true,
    };
  }

  async start(
    input: { categoryId?: string; difficulty?: Difficulty; mode: QuizMode; count: number; lang: string },
    userId?: string,
  ): Promise<QuizStartDto> {
    const where = {
      status: 'PUBLISHED' as const,
      categoryId: input.categoryId,
      difficulty: input.difficulty,
      type: input.mode === 'TRUE_FALSE' ? ('TRUE_FALSE' as const) : undefined,
    };
    const ids = (await this.prisma.question.findMany({ where, select: { id: true } })).map((q) => q.id);
    if (!ids.length) throw new NotFoundException('No questions available for this choice yet');

    // Prefer questions the user has not answered correctly before.
    let pool = shuffle(ids);
    if (userId) {
      const mastered = new Set(
        (
          await this.prisma.quizAnswer.findMany({
            where: { attempt: { userId }, correct: true, questionId: { in: ids } },
            select: { questionId: true },
          })
        ).map((a) => a.questionId),
      );
      pool = [...pool.filter((id) => !mastered.has(id)), ...pool.filter((id) => mastered.has(id))];
    }
    const chosen = pool.slice(0, input.count);

    const rows = await this.prisma.question.findMany({
      where: { id: { in: chosen } },
      include: this.questionInclude(input.lang),
    });
    const byId = new Map(rows.map((r) => [r.id, r]));
    const questions: QuizQuestionDto[] = chosen.flatMap((id) => {
      const q = byId.get(id);
      const p = q && pick(q.translations, input.lang);
      if (!q || !p) return [];
      // Options follow the same language as the question text.
      const options = q.options.map((o) => ({
        id: o.id,
        text:
          o.translations.find((t) => t.languageCode === p.lang)?.text ??
          o.translations.find((t) => t.languageCode === 'en')?.text ??
          '',
      }));
      return [
        {
          id: q.id,
          type: q.type,
          difficulty: q.difficulty,
          prompt: p.t.prompt,
          options: q.type === 'TRUE_FALSE' ? options : shuffle(options),
          lang: p.lang,
          fallback: p.fallback,
        },
      ];
    });

    const attempt = await this.prisma.quizAttempt.create({
      data: {
        userId,
        mode: input.mode,
        categoryId: input.categoryId,
        difficulty: input.difficulty,
        language: input.lang,
        questionIds: questions.map((q) => q.id),
        total: questions.length,
      },
    });
    return {
      attemptId: attempt.id,
      mode: input.mode,
      secondsPerQuestion: input.mode === 'TIMED' ? TIMED_SECONDS_PER_QUESTION : null,
      questions,
    };
  }

  private async getAttempt(attemptId: string, userId?: string) {
    const attempt = await this.prisma.quizAttempt.findUnique({ where: { id: attemptId } });
    if (!attempt) throw new NotFoundException('Quiz not found');
    if (attempt.userId && attempt.userId !== userId) throw new ForbiddenException();
    return attempt;
  }

  async answer(
    attemptId: string,
    questionId: string,
    optionId: string | null,
    userId?: string,
  ): Promise<AnswerResultDto> {
    const attempt = await this.getAttempt(attemptId, userId);
    if (attempt.completedAt) throw new BadRequestException('This quiz is already finished');
    if (!attempt.questionIds.includes(questionId))
      throw new BadRequestException('Question is not part of this quiz');

    const q = await this.prisma.question.findUniqueOrThrow({
      where: { id: questionId },
      include: this.questionInclude(attempt.language),
    });
    if (optionId !== null && !q.options.some((o) => o.id === optionId))
      throw new BadRequestException('Invalid choice');
    const correctOption = q.options.find((o) => o.isCorrect)!;
    const correct = !!optionId && optionId === correctOption.id;
    const exists = await this.prisma.quizAnswer.findUnique({
      where: { attemptId_questionId: { attemptId, questionId } },
    });
    if (!exists) {
      await this.prisma.quizAnswer.create({
        data: { attemptId, questionId, optionId: optionId ?? null, correct },
      });
    }
    const p = pick(q.translations, attempt.language)!;
    return {
      correct: exists ? exists.correct : correct,
      correctOptionId: correctOption.id,
      feedback:
        q.options
          .find((o) => o.id === (exists ? exists.optionId : optionId))
          ?.translations.find((t) => t.languageCode === p.t.languageCode)?.feedback ?? null,
      explanation: p.t.explanation,
      source: q.source ? toSourceRef(q.source, q.sourceSection) : null,
    };
  }

  async complete(attemptId: string, userId?: string): Promise<QuizResultDto> {
    const attempt = await this.getAttempt(attemptId, userId);
    const answers = await this.prisma.quizAnswer.findMany({
      where: { attemptId },
      include: { question: { include: { translations: langFilter(attempt.language) } } },
    });
    const score = answers.filter((a) => a.correct).length;
    if (!attempt.completedAt) {
      await this.prisma.quizAttempt.update({ where: { id: attemptId }, data: { score, completedAt: new Date() } });
    }
    const order = new Map(attempt.questionIds.map((id, i) => [id, i]));
    return {
      attemptId,
      score,
      total: attempt.total,
      percent: attempt.total ? Math.round((score / attempt.total) * 100) : 0,
      review: answers
        .sort((a, b) => (order.get(a.questionId) ?? 0) - (order.get(b.questionId) ?? 0))
        .map((a) => {
          const p = pick(a.question.translations, attempt.language)!;
          return {
            questionId: a.questionId,
            prompt: p.t.prompt,
            correct: a.correct,
            explanation: p.t.explanation,
          };
        }),
    };
  }

  async progress(userId: string, lang: string): Promise<ProgressDto> {
    const [attempts, answers, articlesRead, categories] = await Promise.all([
      this.prisma.quizAttempt.findMany({
        where: { userId, completedAt: { not: null } },
        orderBy: { completedAt: 'desc' },
        take: 10,
      }),
      this.prisma.quizAnswer.findMany({
        where: { attempt: { userId } },
        select: { correct: true, question: { select: { categoryId: true } } },
      }),
      this.prisma.articleRead.count({ where: { userId } }),
      this.prisma.category.findMany({ include: { translations: langFilter(lang) } }),
    ]);
    const totalAttempts = await this.prisma.quizAttempt.count({ where: { userId, completedAt: { not: null } } });
    const per = new Map<string, { answered: number; correct: number }>();
    for (const a of answers) {
      const e = per.get(a.question.categoryId) ?? { answered: 0, correct: 0 };
      e.answered++;
      if (a.correct) e.correct++;
      per.set(a.question.categoryId, e);
    }
    const correct = answers.filter((a) => a.correct).length;
    return {
      totals: {
        attempts: totalAttempts,
        questionsAnswered: answers.length,
        correct,
        percent: answers.length ? Math.round((correct / answers.length) * 100) : 0,
      },
      articlesRead,
      byCategory: categories
        .filter((c) => per.has(c.id))
        .map((c) => {
          const e = per.get(c.id)!;
          const percent = Math.round((e.correct / e.answered) * 100);
          return {
            categoryId: c.id,
            name: pick(c.translations, lang)?.t.name ?? c.slug,
            answered: e.answered,
            correct: e.correct,
            percent,
            needsRevision: e.answered >= 3 && percent < 60,
          };
        })
        .sort((a, b) => a.percent - b.percent),
      recentAttempts: attempts.map((a) => ({
        id: a.id,
        score: a.score,
        total: a.total,
        mode: a.mode,
        completedAt: a.completedAt!.toISOString(),
      })),
    };
  }
}
