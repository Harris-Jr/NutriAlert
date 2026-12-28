import { Global, Injectable, Logger, Module, ServiceUnavailableException } from '@nestjs/common';
import nodemailer, { type Transporter } from 'nodemailer';
import { env, isProd } from '../config/env.js';

/** Nodemailer over any SMTP server. With no SMTP_HOST set, emails are logged. */
@Injectable()
export class MailService {
  private readonly log = new Logger('Mail');
  private readonly transporter: Transporter | null;

  constructor() {
    this.transporter = env.SMTP_HOST
      ? nodemailer.createTransport({
          host: env.SMTP_HOST,
          port: env.SMTP_PORT,
          secure: env.SMTP_SECURE,
          auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
        })
      : null;
  }

  async send(to: string, subject: string, text: string, html?: string) {
    if (!this.transporter) {
      // Never put sign-in codes in production logs: fail instead, so the problem is visible.
      if (isProd) throw new ServiceUnavailableException('Email is not set up yet. Please try again later.');
      this.log.log(`[DEV EMAIL] to=${to} subject="${subject}"\n${text}`);
      return;
    }
    await this.transporter.sendMail({ from: env.MAIL_FROM, to, subject, text, html: html ?? wrap(text) });
  }

  sendCode(to: string, code: string, purpose: 'verify' | 'reset') {
    const subject =
      purpose === 'verify'
        ? `Your ${env.APP_NAME} verification code`
        : `Reset your ${env.APP_NAME} password`;
    const text =
      purpose === 'verify'
        ? `Your verification code is ${code}. It expires in 15 minutes.`
        : `Your password reset code is ${code}. It expires in 15 minutes. If you did not ask for this, you can ignore this email.`;
    return this.send(to, subject, text);
  }
}

function wrap(text: string) {
  const body = text
    .split('\n')
    .map((l) => `<p style="margin:0 0 12px">${l.replace(/</g, '&lt;')}</p>`)
    .join('');
  return `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:24px;color:#1b2a22">
  <h2 style="color:#1f7a4d;margin-top:0">${env.APP_NAME}</h2>${body}
  <p style="color:#6b7a72;font-size:12px;margin-top:24px">Education, not diagnosis.</p></div>`;
}

@Global()
@Module({ providers: [MailService], exports: [MailService] })
export class MailModule {}
