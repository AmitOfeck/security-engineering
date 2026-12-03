import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';

/**
 * Writes every error as `{ "error": "<message>" }` (C-3.3). Client errors keep
 * their message; anything else becomes a generic 500 and the details go only
 * to the log, never to the response.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Exceptions');

  constructor(private readonly adapterHost: HttpAdapterHost) {}

  private get adapter() {
    return this.adapterHost.httpAdapter;
  }

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const { status, message } = this.describe(exception, ctx.getRequest());
    if (status >= 500) {
      this.logger.error(exception);
    }
    this.adapter.reply(ctx.getResponse(), { error: message }, status);
  }

  private describe(
    exception: unknown,
    request: unknown,
  ): { status: number; message: string } {
    if (!(exception instanceof HttpException)) {
      return internalError;
    }
    const status = exception.getStatus();
    if (status >= 500) {
      return internalError;
    }
    // JSON.parse messages can quote the request body; use a fixed message.
    if (exception.cause instanceof SyntaxError) {
      return { status, message: 'Malformed JSON body' };
    }
    if (status === HttpStatus.PAYLOAD_TOO_LARGE) {
      return { status, message: 'Payload too large' };
    }
    // The router's own 404 echoes the method and path; replace it.
    if (
      exception instanceof NotFoundException &&
      exception.message ===
        `Cannot ${this.adapter.getRequestMethod(request)} ${this.adapter.getRequestUrl(request)}`
    ) {
      return { status, message: 'Not found' };
    }
    return { status, message: messageOf(exception) };
  }
}

const internalError = {
  status: HttpStatus.INTERNAL_SERVER_ERROR,
  message: 'Internal server error',
};

/** Validation errors carry a list of messages; join them into one string. */
function messageOf(exception: HttpException): string {
  const response = exception.getResponse();
  if (
    typeof response === 'object' &&
    response !== null &&
    'message' in response
  ) {
    const { message } = response as { message: unknown };
    if (Array.isArray(message)) {
      return message.map(String).join('; ');
    }
    if (typeof message === 'string') {
      return message;
    }
  }
  return exception.message;
}
