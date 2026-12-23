import { BadRequestException } from '@nestjs/common'
import { z } from 'zod'
const tag = z
  .string()
  .trim()
  .min(1)
  .max(40)
  .transform((v) => v.normalize().toLowerCase())
const url = z
  .url({ protocol: /^https?$/ })
  .max(2048)
  .refine((v) => {
    const parsed = new URL(v)
    return (
      /^https?:\/\//i.test(v) &&
      !/[\s\\]/.test(v) &&
      !parsed.username &&
      !parsed.password &&
      parsed.href.length <= 2048
    )
  })
  .transform((v) => new URL(v).href)
const fields = z.strictObject({
  title: z.string().trim().min(1).max(200),
  url,
  description: z.string().trim().max(2000),
  tags: z
    .array(tag)
    .max(20)
    .transform((values) => [...new Set(values)]),
})
export const createSchema = fields.extend({
  description: fields.shape.description.default(''),
  tags: fields.shape.tags.default([]),
})
export const patchSchema = fields
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Supply at least one field')
export const idSchema = z.uuid()
const pagination = {
  limit: z.string().regex(/^\d+$/).pipe(z.coerce.number().int().min(1).max(100)).default(20),
  offset: z.string().regex(/^\d+$/).pipe(z.coerce.number().int().nonnegative()).default(0),
}
export const tagQuery = z.strictObject(pagination)
export const searchSchema = z.strictObject({
  ...pagination,
  q: z.string().trim().min(1).max(200).optional(),
  tag: tag.optional(),
})
export function validate(schema, value) {
  const result = schema.safeParse(value)
  if (!result.success)
    throw new BadRequestException(
      result.error.issues.map((issue) => issue.path.join('.') + ' ' + issue.message),
    )
  return result.data
}
