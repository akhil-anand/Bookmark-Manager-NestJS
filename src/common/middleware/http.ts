import type { Express } from 'express'
import type { Settings } from '../../config/environment.js'
import { randomUUID, createHash, timingSafeEqual } from 'node:crypto'
import { rateLimit } from 'express-rate-limit'
import helmet from 'helmet'
import cors from 'cors'
import { pinoHttp } from 'pino-http'
const digest = (value: string) => createHash('sha256').update(value).digest()
export function mountHttp(app: Express, env: Settings) {
  app.disable('x-powered-by')
  app.use(helmet({ contentSecurityPolicy: { directives: { upgradeInsecureRequests: null } } }))
  app.use(
    pinoHttp({
      level: env.LOG_LEVEL,
      genReqId: () => randomUUID(),
      serializers: {
        req: (r) => ({ id: r.id, method: r.method }),
        res: (r) => ({ status: r.statusCode }),
      },
    }),
  )
  app.use(cors({ origin: env.CORS_ORIGIN ?? false }))
  const limit = rateLimit({
    limit: env.RATE_LIMIT,
    windowMs: 60000,
    legacyHeaders: false,
    standardHeaders: 'draft-8',
    message: { error: 'Too many requests' },
  })
  const expected = env.API_TOKEN && digest(env.API_TOKEN)
  app.use(['/bookmarks', '/tags', '/folders'], limit, (req, res, next) => {
    res.set('Cache-Control', 'no-store')
    if (expected) {
      const token = req.headers.authorization?.match(/^Bearer (\S+)$/i)?.[1]
      if (!token || !timingSafeEqual(digest(token), expected))
        return res.set('WWW-Authenticate', 'Bearer').status(401).json({ error: 'Unauthorized' })
    }
    next()
  })
}
