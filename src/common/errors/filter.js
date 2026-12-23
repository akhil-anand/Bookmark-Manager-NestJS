import { Catch, HttpException } from '@nestjs/common'
export class ErrorFilter {
  catch(err, host) {
    const http = host.switchToHttp()
    const response = http.getResponse()
    const status = err instanceof HttpException ? err.getStatus() : err.status === 413 ? 413 : 500
    if (status >= 500) http.getRequest().log.error({ type: err.name }, 'Request failed')
    const error =
      status >= 500
        ? 'Internal server error'
        : status === 413
          ? 'Body too large'
          : status === 400
            ? 'Invalid request'
            : err.message
    response.status(status).json({ error })
  }
}
Catch()(ErrorFilter)
