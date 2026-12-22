import { Body, Controller, Headers, HttpCode, Module, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import {
  forgotPasswordSchema,
  loginEmailSchema,
  passwordSchema,
  refreshSchema,
  registerEmailSchema,
  requestPhoneOtpSchema,
  resetPasswordSchema,
  verifyEmailSchema,
  verifyPhoneOtpSchema,
} from '@nutrialert/shared';
import { CurrentUser, Public, type RequestUser } from '../common/decorators.js';
import { zod } from '../common/zod.pipe.js';
import { AuthService } from './auth.service.js';
import { CodesService } from './codes.service.js';

const strict = { default: { limit: 5, ttl: 60_000 } };

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public() @Throttle(strict) @Post('register')
  register(@Body(zod(registerEmailSchema)) body: z.infer<typeof registerEmailSchema>) {
    return this.auth.registerEmail(body);
  }

  @Public() @Throttle(strict) @Post('email/resend') @HttpCode(200)
  resend(@Body(zod(forgotPasswordSchema)) body: { email: string }) {
    return this.auth.resendEmailCode(body.email);
  }

  @Public() @Throttle(strict) @Post('email/verify') @HttpCode(200)
  verifyEmail(@Body(zod(verifyEmailSchema)) body: { email: string; code: string }, @Headers('user-agent') ua?: string) {
    return this.auth.verifyEmail(body.email, body.code, ua);
  }

  @Public() @Throttle(strict) @Post('login') @HttpCode(200)
  login(@Body(zod(loginEmailSchema)) body: { email: string; password: string }, @Headers('user-agent') ua?: string) {
    return this.auth.loginEmail(body.email, body.password, ua);
  }

  @Public() @Throttle(strict) @Post('password/forgot') @HttpCode(200)
  forgot(@Body(zod(forgotPasswordSchema)) body: { email: string }) {
    return this.auth.forgotPassword(body.email);
  }

  @Public() @Throttle(strict) @Post('password/reset') @HttpCode(200)
  reset(@Body(zod(resetPasswordSchema)) body: { email: string; code: string; password: string }) {
    return this.auth.resetPassword(body.email, body.code, body.password);
  }

  @Post('password/change') @HttpCode(200)
  change(
    @CurrentUser() user: RequestUser,
    @Body(zod(z.object({ current: z.string().default(''), next: passwordSchema }))) body: { current: string; next: string },
  ) {
    return this.auth.changePassword(user.id, body.current, body.next);
  }

  @Public() @Throttle({ default: { limit: 3, ttl: 60_000 } }) @Post('phone/request') @HttpCode(200)
  requestPhone(@Body(zod(requestPhoneOtpSchema)) body: { phone: string }) {
    return this.auth.requestPhoneOtp(body.phone);
  }

  @Public() @Throttle(strict) @Post('phone/verify') @HttpCode(200)
  verifyPhone(@Body(zod(verifyPhoneOtpSchema)) body: z.infer<typeof verifyPhoneOtpSchema>, @Headers('user-agent') ua?: string) {
    return this.auth.verifyPhoneOtp(body, ua);
  }

  @Public() @Post('refresh') @HttpCode(200)
  refresh(@Body(zod(refreshSchema)) body: { refreshToken: string }, @Headers('user-agent') ua?: string) {
    return this.auth.refresh(body.refreshToken, ua);
  }

  @Public() @Post('logout') @HttpCode(200)
  logout(@Body(zod(refreshSchema)) body: { refreshToken: string }) {
    return this.auth.logout(body.refreshToken);
  }
}

@Module({ controllers: [AuthController], providers: [AuthService, CodesService], exports: [AuthService] })
export class AuthModule {}
