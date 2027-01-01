import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { Response } from 'express';
import { ShopError } from '../shop-error';
import { MESSAGES } from '../constants';

@Catch()
@Injectable()
export class ShopExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();

    if (exception instanceof ShopError) {
      response.status(HttpStatus.OK).json(exception.toBody());
      return;
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === 'object' && body !== null && 'ok' in (body as object)) {
        response.status(status).json(body);
        return;
      }
      const message =
        typeof body === 'string'
          ? body
          : ((body as { message?: string | string[] }).message ?? exception.message);
      response.status(status).json({
        ok: false,
        error: status === HttpStatus.UNAUTHORIZED ? 'UNAUTHORIZED' : status === HttpStatus.FORBIDDEN ? 'FORBIDDEN' : 'INVALID_ARGUMENT',
        message: Array.isArray(message) ? message.join(', ') : message,
      });
      return;
    }

    const detail = exception instanceof Error ? `${exception.name}: ${exception.message}` : String(exception);
    response.status(HttpStatus.OK).json({
      ok: false,
      error: 'INTERNAL_ERROR',
      message: `${MESSAGES.INTERNAL_ERROR} (${detail})`,
    });
  }
}
