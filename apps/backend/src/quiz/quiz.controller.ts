import {
  BadRequestException,
  ForbiddenException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Module,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AiService } from '../scans/ai/ai.service.js';
import { env } from '../config/env.js';
import { lessons } from './lessons.js';
import { z } from 'zod';
import {
  answerSchema,
  CONTENT_STATUSES,
  questionImportRowSchema,
  questionSchema,
  STAFF_ROLES,
  startQuizSchema,
  VERIFIER_ROLES,
} from '@nutrialert/shared';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuditService } from '../common/audit.service.js';
import { CurrentUser, Lang, OptionalAuth, Roles, type RequestUser } from '../common/decorators.js';
import { zod } from '../common/zod.pipe.js';
import { pageParams } from '../common/util.js';
import { QuizService } from './quiz.service.js';
import { ContentModule } from '../content/content.controller.js';
import { ContentService } from '../content/content.service.js';
import { TranslationsService } from '../translations/translations.service.js';

@Controller('quiz')
export class QuizController {
  constructor(private readonly quiz: QuizService) {}

  @OptionalAuth()
  @Post('start')
  start(@Body(zod(startQuizSchema)) b: z.infer<typeof startQuizSchema>, @CurrentUser() u?: RequestUser) {
    return this.quiz.start(b, u?.id);
  }

  @OptionalAuth()
  @Post('attempts/:id/answer')
  @HttpCode(200)
  answer(
    @Param('id') id: string,
    @Body(zod(answerSchema)) b: z.infer<typeof answerSchema>,
    @CurrentUser() u?: RequestUser,
  ) {
    return this.quiz.answer(id, b.questionId, b.optionId, u?.id);
  }

  @OptionalAuth()
  @Post('attempts/:id/complete')
  @HttpCode(200)
  complete(@Param('id') id: string, @CurrentUser() u?: RequestUser) {
    return this.quiz.complete(id, u?.id);
  }

  @Get('progress')
  progress(@CurrentUser() u: RequestUser, @Lang() lang: string) {
    return this.quiz.progress(u.id, lang);
  }
}

const generateSchema = z
  .object({
    categoryId: z.string().min(1).max(100),
    type: z.enum(['TRUE_FALSE', 'MULTIPLE_CHOICE']),
    difficulty: z.enum(['EASY', 'MEDIUM', 'HARD']),
    useGemini: z.boolean().optional(),
    confirmedAdult: z.boolean().optional(),
  })
  .strict();
const choice = z.object({ text: z.string().trim().min(1).max(220), feedback: z.string().trim().min(5).max(500) });
const draftSchema = z.object({
  prompt: z.string().trim().min(5).max(500),
  explanation: z.string().trim().min(5).max(800),
  correctAnswer: choice,
  wrongAnswers: z.array(choice).min(1).max(3),
});
const adminQuestionSchema = questionSchema.extend({
  prompt: z.string().min(3).optional(),
  explanation: z.string().min(3).optional(),
  feedback: z.array(z.string().trim().max(500)).optional(),
  optionTexts: z.array(z.string()).optional(), // English text per option, same order as options
});

@Controller('admin/questions')
@Roles(...STAFF_ROLES)
export class QuestionsAdminController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiService,
    private readonly audit: AuditService,
    private readonly content: ContentService,
  ) {}

  @Roles('EDITOR', 'REVIEWER')
  @Get('draft-providers')
  draftProviders(@CurrentUser() u: RequestUser) {
    return {gemini: env.ADMIN_QUIZ_PROVIDER === 'gemini' && env.GEMINI_STAFF_IDS.includes(u.id)};
  }

  // Only curated, bundled lesson text is sent. Ignore user data and all free-form inputs.
  @Roles('EDITOR', 'REVIEWER')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('generate')
  @HttpCode(200)
  async generate(@Body(zod(generateSchema)) b: z.infer<typeof generateSchema>, @CurrentUser() u: RequestUser) {
    if (b.useGemini && (!b.confirmedAdult || !this.draftProviders(u).gemini))
      throw new ForbiddenException('Gemini is restricted to approved adult staff.');
    const category = await this.prisma.category.findUnique({ where: { id: b.categoryId } });
    const lesson = lessons.find((l) => l.category === category?.slug);
    if (!lesson) throw new BadRequestException('Choose a topic with a bundled lesson.');
    const title = {
      foodAct: 'Food Safety Act, 2019 (Zambia)',
      fiveKeys: 'WHO Five Keys to Safer Food',
      healthyDiet: 'WHO Healthy Diet Fact Sheet',
    }[lesson.source];
    const source = await this.prisma.source.findUnique({ where: { title } });
    if (!source) throw new BadRequestException('Load the lesson sources first.');
    const tf = b.type === 'TRUE_FALSE';
    const raw = await this.ai.quizDraft(
      'Write one English school quiz item based solely on the lesson. Use simple language. Avoid medical advice. Return JSON only.',
      [
        'Test one explicit fact from the lesson below. Use only items and facts named in it. Do not ask about taste, customs, popularity or preferences. Never infer that a food is unhealthy or unusual because it is absent from the lesson.',
        'Focus on this teaching point: ' + lesson.checks[['EASY', 'MEDIUM', 'HARD'].indexOf(b.difficulty)][3],
        lesson.body,
        b.difficulty,
        tf
          ? 'Write a true or false statement. Use True and False, with one wrong answer.'
          : 'Write a question with one correct answer and three distinct wrong answers.',
        'Exactly one answer must be correct. Put the answer supported by the lesson in correctAnswer. Explain each choice in its own feedback sentence. Give a separate takeaway in explanation.',
        'JSON shape: {"prompt":"...","correctAnswer":{"text":"...","feedback":"..."},"wrongAnswers":[{"text":"...","feedback":"..."}],"explanation":"..."}',
      ].join('\n'),
      z.toJSONSchema(draftSchema.extend({ wrongAnswers: z.array(choice).length(tf ? 1 : 3) })),
      b.useGemini === true,
    );
    const invalid = new BadRequestException('Incomplete AI draft. Try again or enter a question manually.');
    let data: unknown;
    try {
      data = JSON.parse(raw);
    } catch {
      throw invalid;
    }
    const result = draftSchema.safeParse(data);
    if (!result.success) throw invalid;
    const { prompt, explanation, correctAnswer, wrongAnswers } = result.data;
    // Keep feedback attached to its answer through sorting and learner-side shuffling.
    const options = [correctAnswer, ...wrongAnswers];
    if (tf && correctAnswer.text.toLowerCase() === 'false') options.reverse();
    const labels = options.map((o) => o.text.toLowerCase());
    if (
      new Set(labels).size !== options.length ||
      (tf ? labels.join('|') !== 'true|false' : options.length !== 4)
    )
      throw invalid;
    await this.audit.record(u.id, 'question.generate', 'category', b.categoryId, {
      provider: b.useGemini ? 'gemini' : 'ollama',
    });
    return {
      prompt,
      explanation,
      lessonText: lesson.body,
      sourceUrl: source.url?.startsWith('https://') ? source.url : null,
      sourceId: source.id,
      sourceSection: lesson.section,
      options: options.map((o) => ({ ...o, isCorrect: o === correctAnswer })),
    };
  }

  @Get()
  async list(
    @Query()
    q: {
      page?: string;
      pageSize?: string;
      status?: string;
      categoryId?: string;
      difficulty?: string;
      q?: string;
    },
  ) {
    const { skip, take, page, pageSize } = pageParams(q);
    const where = {
      status: (CONTENT_STATUSES as readonly string[]).includes(q.status ?? '') ? (q.status as 'DRAFT') : undefined,
      categoryId: q.categoryId || undefined,
      difficulty: ['EASY', 'MEDIUM', 'HARD'].includes(q.difficulty ?? '') ? (q.difficulty as 'EASY') : undefined,
      ...(q.q ? { translations: { some: { prompt: { contains: q.q, mode: 'insensitive' as const } } } } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.question.findMany({
        where,
        skip,
        take,
        orderBy: { updatedAt: 'desc' },
        include: { translations: true },
      }),
      this.prisma.question.count({ where }),
    ]);
    return {
      items: items.map((x) => ({
        id: x.id,
        categoryId: x.categoryId,
        type: x.type,
        difficulty: x.difficulty,
        status: x.status,
        updatedAt: x.updatedAt,
        prompt: x.translations.find((t) => t.languageCode === 'en')?.prompt ?? '',
        languages: TranslationsService.statusMap(x.translations),
      })),
      total,
      page,
      pageSize,
    };
  }

  @Get('stats')
  async stats() {
    const rows = await this.prisma.question.groupBy({ by: ['categoryId', 'difficulty', 'status'], _count: true });
    return rows;
  }

  @Get(':id')
  async get(@Param('id') id: string) {
    const q = await this.prisma.question.findUnique({
      where: { id },
      include: {
        options: { orderBy: { order: 'asc' }, include: { translations: { where: { languageCode: 'en' } } } },
      },
    });
    if (!q) throw new NotFoundException();
    return q;
  }

  @Roles('EDITOR', 'REVIEWER')
  @Post()
  async create(
    @Body(zod(adminQuestionSchema)) b: z.infer<typeof adminQuestionSchema>,
    @CurrentUser() u: RequestUser,
  ) {
    if (
      b.options.filter((o) => o.isCorrect).length !== 1 ||
      (b.feedback && b.feedback.length !== b.options.length)
    )
      throw new BadRequestException('Check the answer key and feedback.');
    if (!b.prompt || !b.explanation || !b.optionTexts || b.optionTexts.length !== b.options.length) {
      throw new BadRequestException('prompt, explanation and text for every option are required');
    }
    const q = await this.prisma.question.create({
      data: {
        categoryId: b.categoryId,
        type: b.type,
        difficulty: b.difficulty,
        sourceId: b.sourceId || null,
        sourceSection: b.sourceSection,
        translations: {
          create: { languageCode: 'en', prompt: b.prompt, explanation: b.explanation, translatedById: u.id },
        },
        options: {
          create: b.options.map((o, i) => ({
            order: i,
            isCorrect: o.isCorrect,
            translations: {
              create: { languageCode: 'en', text: b.optionTexts![i], feedback: b.feedback?.[i] || null },
            },
          })),
        },
      },
    });
    await this.audit.record(u.id, 'question.create', 'question', q.id);
    return q;
  }

  /** Update structure (category, difficulty, which option is correct). Text is edited via translations. */
  @Roles('EDITOR', 'REVIEWER')
  @Patch(':id')
  async update(
    @Param('id') id: string,
    @Body(zod(questionSchema.partial())) b: Partial<z.infer<typeof questionSchema>>,
    @CurrentUser() u: RequestUser,
  ) {
    const { options, ...rest } = b;
    await this.prisma.$transaction(async (tx) => {
      await tx.question.update({
        where: { id },
        data: { ...rest, sourceId: rest.sourceId === '' ? null : rest.sourceId },
      });
      if (options) {
        const existing = await tx.questionOption.findMany({ where: { questionId: id } });
        if (
          options.some((o) => o.id && !existing.some((e) => e.id === o.id)) ||
          options.filter((o) => o.isCorrect).length !== 1
        )
          throw new BadRequestException('Invalid option or key');
        if (options.some((o) => o.isCorrect && !existing.some((e) => e.id === o.id && e.isCorrect))) {
          await tx.questionOptionTranslation.updateMany({
            where: { option: { questionId: id } },
            data: { feedback: null },
          });
        }
        const keep = new Set(options.filter((o) => o.id).map((o) => o.id));
        await tx.questionOption.deleteMany({ where: { questionId: id, id: { notIn: [...keep] as string[] } } });
        for (const [i, o] of options.entries()) {
          if (o.id && existing.some((e) => e.id === o.id)) {
            await tx.questionOption.update({ where: { id: o.id }, data: { order: i, isCorrect: o.isCorrect } });
          } else {
            await tx.questionOption.create({ data: { questionId: id, order: i, isCorrect: o.isCorrect } });
          }
        }
        // Answer key changed → back to review.
        await tx.question.updateMany({ where: { id, status: 'PUBLISHED' }, data: { status: 'IN_REVIEW' } });
      }
    });
    await this.audit.record(u.id, 'question.update', 'question', id);
    return this.get(id);
  }

  @Roles(...VERIFIER_ROLES)
  @Post(':id/publish')
  async publish(@Param('id') id: string, @CurrentUser() u: RequestUser) {
    await this.content.assertPublishable('question', id);
    const q = await this.prisma.question.update({ where: { id }, data: { status: 'PUBLISHED' } });
    await this.audit.record(u.id, 'question.publish', 'question', id);
    return q;
  }

  /** Publish every question whose English text is verified (after a review session). */
  @Roles(...VERIFIER_ROLES)
  @Post('publish-verified')
  async publishVerified(@CurrentUser() u: RequestUser) {
    const r = await this.prisma.question.updateMany({
      where: {
        status: { in: ['DRAFT', 'IN_REVIEW'] },
        translations: { some: { languageCode: 'en', status: 'VERIFIED' } },
      },
      data: { status: 'PUBLISHED' },
    });
    await this.audit.record(u.id, 'question.publish_bulk', 'question', undefined, { count: r.count });
    return { published: r.count };
  }

  @Roles('EDITOR', 'REVIEWER')
  @Post(':id/status')
  async setStatus(
    @Param('id') id: string,
    @Body(zod(z.object({ status: z.enum(['DRAFT', 'IN_REVIEW', 'ARCHIVED']) })))
    b: { status: 'DRAFT' | 'IN_REVIEW' | 'ARCHIVED' },
    @CurrentUser() u: RequestUser,
  ) {
    const q = await this.prisma.question.update({ where: { id }, data: { status: b.status } });
    await this.audit.record(u.id, `question.${b.status.toLowerCase()}`, 'question', id);
    return q;
  }

  @Roles('ADMIN')
  @Delete(':id')
  async remove(@Param('id') id: string, @CurrentUser() u: RequestUser) {
    await this.prisma.question.delete({ where: { id } });
    await this.audit.record(u.id, 'question.delete', 'question', id);
    return { ok: true };
  }

  /**
   * Bulk import of the question bank (e.g. the client's ~400 vetted questions).
   * Rows land as PENDING_REVIEW; an ADMIN may import as VERIFIED when the
   * questions were already vetted offline (recorded in the audit log).
   */
  @Roles('EDITOR', 'REVIEWER')
  @Post('import')
  async import(
    @Body(zod(z.object({ rows: z.array(z.unknown()).min(1).max(2000), markVerified: z.boolean().default(false) })))
    b: { rows: unknown[]; markVerified: boolean },
    @CurrentUser() u: RequestUser,
  ) {
    if (b.markVerified && u.role !== 'ADMIN')
      throw new BadRequestException('Only an admin can import as verified');
    const [cats, sources] = await Promise.all([this.prisma.category.findMany(), this.prisma.source.findMany()]);
    const catBySlug = new Map(cats.map((c) => [c.slug, c.id]));
    const srcByTitle = new Map(sources.map((s) => [s.title.toLowerCase(), s.id]));
    const errors: { row: number; message: string }[] = [];
    let created = 0;
    for (const [i, raw] of b.rows.entries()) {
      const parsed = questionImportRowSchema.safeParse(raw);
      if (!parsed.success) {
        errors.push({
          row: i + 1,
          message: parsed.error.issues.map((x) => `${x.path.join('.')}: ${x.message}`).join('; '),
        });
        continue;
      }
      const r = parsed.data;
      const categoryId = catBySlug.get(r.category);
      if (!categoryId) {
        errors.push({ row: i + 1, message: `Unknown category "${r.category}"` });
        continue;
      }
      if (r.correctIndex >= r.options.length) {
        errors.push({ row: i + 1, message: 'correctIndex out of range' });
        continue;
      }
      const sourceId = r.source ? srcByTitle.get(r.source.toLowerCase()) : undefined;
      if (r.source && !sourceId) {
        errors.push({ row: i + 1, message: `Unknown source "${r.source}"` });
        continue;
      }
      await this.prisma.question.create({
        data: {
          categoryId,
          type: r.type,
          difficulty: r.difficulty,
          sourceId,
          sourceSection: r.sourceSection,
          status: 'IN_REVIEW',
          translations: {
            create: {
              languageCode: 'en',
              prompt: r.prompt,
              explanation: r.explanation,
              translatedById: u.id,
              status: b.markVerified ? 'VERIFIED' : 'PENDING_REVIEW',
              verifiedById: b.markVerified ? u.id : null,
              verifiedAt: b.markVerified ? new Date() : null,
              reviewNote: b.markVerified ? 'Imported as vetted offline' : null,
            },
          },
          options: {
            create: r.options.map((text, idx) => ({
              order: idx,
              isCorrect: idx === r.correctIndex,
              translations: { create: { languageCode: 'en', text } },
            })),
          },
        },
      });
      created++;
    }
    await this.audit.record(u.id, 'question.import', 'question', undefined, {
      created,
      errors: errors.length,
      markVerified: b.markVerified,
    });
    return { created, errors };
  }
}

@Module({
  imports: [ContentModule],
  controllers: [QuizController, QuestionsAdminController],
  providers: [QuizService],
})
export class QuizModule {}
