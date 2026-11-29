import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';

interface LaravelError {
  code: string;
  message: string;
}

/**
 * Produces the Laravel-style error envelope the Flutter client expects:
 *   { "message": "...", "errors": [ { "code": "...", "message": "..." } ] }
 *
 * The client reads `response.body['message']` and `response.body['errors'][0]['code']`
 * (e.g. social-login returns 403 with errors[0].code === 'email').
 */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message = 'Server error';
    let errors: LaravelError[] = [];

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const res = exception.getResponse();
      if (typeof res === 'string') {
        message = res;
        errors = [{ code: this.codeFor(status), message: res }];
      } else if (typeof res === 'object' && res !== null) {
        const body = res as Record<string, unknown>;
        message =
          (body.message as string) ?? exception.message ?? 'Request failed';
        if (Array.isArray(body.errors)) {
          errors = body.errors as LaravelError[];
        } else if (Array.isArray(body.message)) {
          // class-validator default: message is an array of strings
          const list = body.message as string[];
          message = list[0] ?? 'Validation failed';
          errors = list.map((m) => ({ code: 'validation', message: m }));
        } else {
          errors = [{ code: this.codeFor(status), message }];
        }
      }
    } else if (exception instanceof Error) {
      message = exception.message;
      errors = [{ code: 'server_error', message }];
      this.logger.error(exception.message, exception.stack);
    }

    if (errors.length === 0) {
      errors = [{ code: this.codeFor(status), message }];
    }

    response.status(status).json({ message, errors });

    if (status >= 500) {
      this.logger.error(`${request.method} ${request.url} -> ${status}: ${message}`);
    }
  }

  private codeFor(status: number): string {
    switch (status) {
      case HttpStatus.UNAUTHORIZED:
        return 'auth';
      case HttpStatus.FORBIDDEN:
        return 'forbidden';
      case HttpStatus.NOT_FOUND:
        return 'not_found';
      case HttpStatus.UNPROCESSABLE_ENTITY:
      case HttpStatus.BAD_REQUEST:
        return 'validation';
      default:
        return 'server_error';
    }
  }
}
