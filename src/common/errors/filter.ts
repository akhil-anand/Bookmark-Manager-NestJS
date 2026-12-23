import { Catch, HttpException, type ArgumentsHost, type ExceptionFilter } from '@nestjs/common'
import type { Request, Response } from 'express'
@Catch()
export class ErrorFilter implements ExceptionFilter {
  catch(err: unknown, host: ArgumentsHost) {
    const http = host.switchToHttp()
    const response = http.getResponse<Response>()
    const failure = err instanceof Error ? err : new Error('Request failed')
    const status =
      err instanceof HttpException
        ? err.getStatus()
        : 'status' in failure && failure.status === 413
          ? 413
          : 500
    if (status >= 500)
      http.getRequest<Request>().log.error({ type: failure.name }, 'Request failed')
    const error =
      status >= 500
        ? 'Internal server error'
        : status === 413
          ? 'Body too large'
          : status === 400
            ? 'Invalid request'
            : failure.message
    response.status(status).json({ error })
  }
}
