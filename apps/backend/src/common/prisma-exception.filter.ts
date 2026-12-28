import { ArgumentsHost, Catch, HttpStatus, Logger } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { Prisma } from '../generated/prisma/client.js';

/**
 * Turns database errors caused by bad input into clear 4xx answers instead of
 * a 500, without revealing table or column names. Anything else still goes to
 * Nest's default handler.
 */
@Catch(Prisma.PrismaClientKnownRequestError, Prisma.PrismaClientValidationError)
export class PrismaExceptionFilter extends BaseExceptionFilter {
  private readonly log = new Logger('Database');

  override catch(err: Prisma.PrismaClientKnownRequestError | Prisma.PrismaClientValidationError, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse();
    if (err instanceof Prisma.PrismaClientValidationError) {
      return res.status(HttpStatus.BAD_REQUEST).json({ statusCode: 400, message: 'Invalid request' });
    }
    switch (err.code) {
      case 'P2025': // record not found
      case 'P2001':
        return res.status(HttpStatus.NOT_FOUND).json({ statusCode: 404, message: 'Not found' });
      case 'P2002': // unique constraint
        return res.status(HttpStatus.CONFLICT).json({ statusCode: 409, message: 'This already exists' });
      case 'P2003': // foreign key
      case 'P2000': // value too long
      case 'P2006':
      case 'P2007':
      case 'P2023': // malformed id
        return res.status(HttpStatus.BAD_REQUEST).json({ statusCode: 400, message: 'Invalid request' });
      default:
        // Text with a NUL character, which Postgres can't store.
        if (err.message.includes('22021')) {
          return res.status(HttpStatus.BAD_REQUEST).json({ statusCode: 400, message: 'Invalid characters in request' });
        }
        this.log.error(`${err.code}: ${err.message}`);
        return super.catch(err, host);
    }
  }
}
