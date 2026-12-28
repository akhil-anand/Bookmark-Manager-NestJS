import { z } from 'zod'
import { Injectable } from '@nestjs/common'
import { BookmarkRepository } from './bookmark.repository.js'
import {
  validate,
  createSchema,
  patchSchema,
  searchSchema,
  tagQuery,
  idSchema,
} from '../../common/utils/validation.js'
@Injectable()
export class BookmarkService {
  constructor(private readonly repository: BookmarkRepository) {}
  tree() {
    return this.repository.tree()
  }
  createFolder(body: unknown) {
    const folder = z.strictObject({
      name: z.string().trim().min(1).max(100),
      parentId: idSchema.optional(),
      bookmarkIds: z.array(idSchema).max(100).default([]),
    })
    return this.repository.createFolder(validate(folder, body))
  }
  deleteFolder(id: string) {
    this.repository.deleteFolder(validate(idSchema, id))
  }
  create(body: unknown) {
    return this.repository.save(validate(createSchema, body))
  }
  list(query: unknown) {
    return this.repository.list(validate(searchSchema, query))
  }
  tags(query: unknown) {
    return this.repository.tags(validate(tagQuery, query))
  }
  get(id: string) {
    return this.repository.get(validate(idSchema, id))
  }
  update(id: string, body: unknown) {
    return this.repository.save(validate(patchSchema, body), validate(idSchema, id))
  }
  remove(id: string) {
    this.repository.remove(validate(idSchema, id))
  }
}
