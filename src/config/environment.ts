import { z } from 'zod'
const envSchema = z
  .object({
    NODE_ENV: z.enum(['production', 'development', 'test']).default('development'),
    HOST: z.string().trim().min(1).default('127.0.0.1'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    DB_PATH: z.string().min(1).default('bookmarks.sqlite'),
    LOG_LEVEL: z.enum(['silent', 'debug', 'info', 'warn', 'error']).default('info'),
    RATE_LIMIT: z.coerce.number().int().positive().max(10000).default(120),
    CORS_ORIGIN: z
      .url({ protocol: /^https?$/ })
      .refine((v) => new URL(v).origin === v)
      .optional(),
    API_TOKEN: z
      .string()
      .regex(/^[A-Za-z0-9_-]{32,256}$/)
      .optional(),
  })
  .refine(
    (e) =>
      Boolean(e.API_TOKEN) ||
      (e.NODE_ENV !== 'production' && ['127.0.0.1', '::1'].includes(e.HOST)),
    { message: 'Set API_TOKEN for production or network access' },
  )
export function readEnvironment(input: unknown = process.env) {
  const result = envSchema.safeParse(input)
  if (!result.success)
    throw Error(result.error.issues.map((i) => i.path.join('.') + ' ' + i.message).join(', '))
  return result.data
}
export type Settings = z.infer<typeof envSchema>
