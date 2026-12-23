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
