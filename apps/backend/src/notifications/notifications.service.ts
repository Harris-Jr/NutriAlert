import { Body, Controller, Delete, Get, Global, HttpCode, Injectable, Logger, Module, Post } from '@nestjs/common';
import webpush from 'web-push';
import { z } from 'zod';
import { pushTokenSchema } from '@nutrialert/shared';
import { PrismaService } from '../prisma/prisma.service.js';
import { CurrentUser, Lang, OptionalAuth, Public, type RequestUser } from '../common/decorators.js';
import { zod } from '../common/zod.pipe.js';
import { env } from '../config/env.js';

export interface PushMessage {
  title: string;
  body: string;
  url?: string;
  data?: Record<string, unknown>;
}

/** Expo push (Android/iOS apps) + Web Push (PWA, incl. iOS once added to Home Screen). */
@Injectable()
export class NotificationsService {
  private readonly log = new Logger('Push');
  private readonly webPushReady: boolean;

  constructor(private readonly prisma: PrismaService) {
    this.webPushReady = !!(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY);
    if (this.webPushReady) webpush.setVapidDetails(env.VAPID_SUBJECT, env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY);
    else this.log.warn('VAPID keys missing — PWA push disabled.');
  }

  async register(input: z.infer<typeof pushTokenSchema>, lang: string, userId?: string) {
    await this.prisma.pushToken.upsert({
      where: { token: input.token },
      create: { ...input, subscription: input.subscription ?? undefined, userId, language: lang },
      update: { userId: userId ?? undefined, language: lang, subscription: input.subscription ?? undefined },
    });
    return { ok: true };
  }

  async unregister(token: string, userId?: string) {
    // A guest device's token can be removed by whoever holds it; a signed-in user's only by that user.
    await this.prisma.pushToken.deleteMany({ where: { token, OR: [{ userId: null }, ...(userId ? [{ userId }] : [])] } });
    return { ok: true };
  }

  /**
   * Sends to every device of users who opted in (and to guest devices).
   * `messageFor(lang)` returns the verified text for each device language.
   */
  async broadcast(messageFor: (lang: string) => PushMessage) {
    const tokens = await this.prisma.pushToken.findMany({
      where: { OR: [{ userId: null }, { user: { alertsOptIn: true } }] },
    });
    const expo = tokens.filter((t) => t.kind === 'EXPO');
    const web = tokens.filter((t) => t.kind === 'WEBPUSH');
    let sent = 0;

    for (let i = 0; i < expo.length; i += 100) {
      const batch = expo.slice(i, i + 100);
      const res = await fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          accept: 'application/json',
          ...(env.EXPO_ACCESS_TOKEN ? { authorization: `Bearer ${env.EXPO_ACCESS_TOKEN}` } : {}),
        },
        body: JSON.stringify(
          batch.map((t) => {
            const m = messageFor(t.language);
            return { to: t.token, title: m.title, body: m.body, sound: 'default', priority: 'high', data: { url: m.url, ...m.data } };
          }),
        ),
      }).catch((e) => {
        this.log.error(`Expo push failed: ${e.message}`);
        return null;
      });
      if (res?.ok) {
        const json = (await res.json()) as { data?: { status: string; details?: { error?: string } }[] };
        const dead = (json.data ?? [])
          .map((r, idx) => (r.details?.error === 'DeviceNotRegistered' ? batch[idx].token : null))
          .filter(Boolean) as string[];
        if (dead.length) await this.prisma.pushToken.deleteMany({ where: { token: { in: dead } } });
        sent += batch.length - dead.length;
      }
    }

    if (this.webPushReady) {
      for (const t of web) {
        if (!t.subscription) continue;
        try {
          await webpush.sendNotification(t.subscription as unknown as webpush.PushSubscription, JSON.stringify(messageFor(t.language)));
          sent++;
        } catch (e) {
          const code = (e as { statusCode?: number }).statusCode;
          if (code === 404 || code === 410) await this.prisma.pushToken.delete({ where: { id: t.id } }).catch(() => undefined);
          else this.log.warn(`Web push failed: ${(e as Error).message}`);
        }
      }
    }
    return { sent };
  }
}

@Controller('push')
export class NotificationsController {
  constructor(private readonly svc: NotificationsService) {}

  @Public() @Get('config')
  config() {
    return { vapidPublicKey: env.VAPID_PUBLIC_KEY || null };
  }

  @OptionalAuth() @Post('register') @HttpCode(200)
  register(@Body(zod(pushTokenSchema)) b: z.infer<typeof pushTokenSchema>, @Lang() lang: string, @CurrentUser() u?: RequestUser) {
    return this.svc.register(b, lang, u?.id);
  }

  @OptionalAuth() @Delete('register')
  unregister(@Body(zod(z.object({ token: z.string() }))) b: { token: string }, @CurrentUser() u?: RequestUser) {
    return this.svc.unregister(b.token, u?.id);
  }
}

@Global()
@Module({ controllers: [NotificationsController], providers: [NotificationsService], exports: [NotificationsService] })
export class NotificationsModule {}
