import {
  BadRequestException,
  Controller,
  Global,
  Injectable,
  Logger,
  Module,
  Post,
  ServiceUnavailableException,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { randomUUID } from 'node:crypto';
import { STAFF_ROLES } from '@nutrialert/shared';
import { env } from '../config/env.js';
import { Roles } from '../common/decorators.js';
import { detectImage } from '../common/util.js';

/** S3-compatible storage: Supabase Storage, Cloudflare R2, AWS S3 or MinIO. */
@Injectable()
export class StorageService {
  private readonly log = new Logger('Storage');
  private readonly client: S3Client | null;

  constructor() {
    this.client =
      env.S3_ENDPOINT || env.S3_ACCESS_KEY
        ? new S3Client({
            endpoint: env.S3_ENDPOINT || undefined,
            region: env.S3_REGION,
            forcePathStyle: env.S3_FORCE_PATH_STYLE,
            credentials: { accessKeyId: env.S3_ACCESS_KEY, secretAccessKey: env.S3_SECRET_KEY },
          })
        : null;
    if (!this.client) this.log.warn('S3 storage not configured — uploads disabled, scan photos never stored.');
  }

  get configured() {
    return !!this.client;
  }

  async put(key: string, body: Buffer, contentType: string) {
    if (!this.client) throw new ServiceUnavailableException('File storage is not configured');
    await this.client.send(new PutObjectCommand({ Bucket: env.S3_BUCKET, Key: key, Body: body, ContentType: contentType }));
    return key;
  }

  publicUrl(key: string) {
    return env.S3_PUBLIC_URL ? `${env.S3_PUBLIC_URL.replace(/\/$/, '')}/${key}` : key;
  }

  async signedUrl(key: string, seconds = 600) {
    if (!this.client) return null;
    return getSignedUrl(this.client, new GetObjectCommand({ Bucket: env.S3_BUCKET, Key: key }), { expiresIn: seconds });
  }

  async remove(key: string) {
    if (!this.client) return;
    try {
      await this.client.send(new DeleteObjectCommand({ Bucket: env.S3_BUCKET, Key: key }));
    } catch (e) {
      this.log.warn(`Delete failed for ${key}: ${(e as Error).message}`);
    }
  }
}

const IMAGE_TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

@Controller('admin/uploads')
export class UploadsController {
  constructor(private readonly storage: StorageService) {}

  /** Content images for guides (public bucket path). */
  @Roles(...STAFF_ROLES)
  @Post()
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5_000_000 } }))
  async upload(@UploadedFile() file?: Express.Multer.File) {
    if (!file) throw new BadRequestException('No file');
    // Check the real bytes; a declared image/png can hide an HTML page or a script.
    const actual = detectImage(file.buffer);
    const ext = actual ? IMAGE_TYPES[actual] : undefined;
    if (!actual || !ext) throw new BadRequestException('Only JPEG, PNG or WebP images');
    const key = `content/${randomUUID()}.${ext}`;
    await this.storage.put(key, file.buffer, actual);
    return { key, url: this.storage.publicUrl(key) };
  }
}

@Global()
@Module({ controllers: [UploadsController], providers: [StorageService], exports: [StorageService] })
export class StorageModule {}
