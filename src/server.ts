import { pino } from 'pino'
import { readEnvironment } from './config/environment.js'
import { createApp } from './app.js'
const env = readEnvironment()
const log = pino({ level: env.LOG_LEVEL })
const app = await createApp(env)
await app.listen(env.PORT, env.HOST)
log.info({ host: env.HOST, port: env.PORT }, 'Bookmark Manager listening')
