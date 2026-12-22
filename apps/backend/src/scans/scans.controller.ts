import { Body, Controller, Get, HttpCode, Module, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import { labelTextSchema, recalcSchema } from '@nutrialert/shared';
import { CurrentUser, Lang, OptionalAuth, type RequestUser } from '../common/decorators.js';
import { zod } from '../common/zod.pipe.js';
import { env } from '../config/env.js';
import { ScansService } from './scans.service.js';
import { FoodsModule } from '../foods/foods.controller.js';
import { IngredientsModule } from '../ingredients/ingredients.controller.js';

/** AI calls cost money: guests get a lower limit than signed-in users. */
const scanLimit = { default: { limit: 10, ttl: 60 * 60_000 } };
const upload = FileInterceptor('image', { limits: { fileSize: env.SCAN_MAX_BYTES } });

@Controller('scans')
export class ScansController {
  constructor(private readonly scans: ScansService) {}

  @OptionalAuth() @Throttle(scanLimit) @Post('label') @HttpCode(200) @UseInterceptors(upload)
  async label(@UploadedFile() file: Express.Multer.File | undefined, @Lang() lang: string, @CurrentUser() u?: RequestUser) {
    return { ...(await this.scans.scanLabel({ image: this.scans.validateImage(file) }, lang, u?.id)), demo: env.AI_PROVIDER === 'mock' };
  }

  @OptionalAuth() @Throttle(scanLimit) @Post('label-text') @HttpCode(200)
  async labelText(@Body(zod(labelTextSchema)) b: z.infer<typeof labelTextSchema>, @CurrentUser() u?: RequestUser) {
    return { ...(await this.scans.scanLabel({ text: b.text }, b.lang, u?.id)), demo: env.AI_PROVIDER === 'mock' };
  }

  @OptionalAuth() @Throttle(scanLimit) @Post('food') @HttpCode(200) @UseInterceptors(upload)
  async food(@UploadedFile() file: Express.Multer.File | undefined, @Lang() lang: string, @CurrentUser() u?: RequestUser) {
    return { ...(await this.scans.scanFood(this.scans.validateImage(file), lang, u?.id)), demo: env.AI_PROVIDER === 'mock' };
  }

  @OptionalAuth() @Post('food/recalculate') @HttpCode(200)
  recalc(@Body(zod(recalcSchema)) b: z.infer<typeof recalcSchema>) {
    return this.scans.recalculate(b.items, b.lang);
  }

  @Get('history')
  history(@CurrentUser() u: RequestUser) {
    return this.scans.history(u.id);
  }
}

@Module({ imports: [FoodsModule, IngredientsModule], controllers: [ScansController], providers: [ScansService] })
export class ScansModule {}
