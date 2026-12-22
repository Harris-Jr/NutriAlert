import { Global, Injectable, Logger, Module } from '@nestjs/common';
import { env } from '../config/env.js';

/**
 * SMS for phone sign-in codes.
 *  - console:         prints to the server log (development)
 *  - africastalking:  Africa's Talking bulk SMS API
 *  - twilio:          Twilio Messages API
 * Note: business SMS in Zambia needs a sender ID registered under ZICTA and
 * approved by MTN, Airtel and Zamtel — start that process early.
 */
@Injectable()
export class SmsService {
  private readonly log = new Logger('SMS');

  async send(to: string, message: string): Promise<void> {
    switch (env.SMS_PROVIDER) {
      case 'africastalking':
        return this.africasTalking(to, message);
      case 'twilio':
        return this.twilio(to, message);
      default:
        this.log.log(`[DEV SMS] to=${to}: ${message}`);
    }
  }

  private async africasTalking(to: string, message: string) {
    const body = new URLSearchParams({ username: env.AT_USERNAME, to, message });
    if (env.AT_SENDER_ID) body.set('from', env.AT_SENDER_ID);
    const host =
      env.AT_USERNAME === 'sandbox' ? 'api.sandbox.africastalking.com' : 'api.africastalking.com';
    const res = await fetch(`https://${host}/version1/messaging`, {
      method: 'POST',
      headers: {
        apiKey: env.AT_API_KEY,
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body,
    });
    if (!res.ok) throw new Error(`Africa's Talking error ${res.status}: ${await res.text()}`);
  }

  private async twilio(to: string, message: string) {
    const auth = Buffer.from(`${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`).toString('base64');
    const res = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${env.TWILIO_ACCOUNT_SID}/Messages.json`,
      {
        method: 'POST',
        headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ To: to, From: env.TWILIO_FROM, Body: message }),
      },
    );
    if (!res.ok) throw new Error(`Twilio error ${res.status}: ${await res.text()}`);
  }
}

@Global()
@Module({ providers: [SmsService], exports: [SmsService] })
export class SmsModule {}
