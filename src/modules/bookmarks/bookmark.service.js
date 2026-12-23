import {
  validate,
  createSchema,
  patchSchema,
  searchSchema,
  tagQuery,
  idSchema,
} from '../../common/utils/validation.js'
export class BookmarkService {
  constructor(repository) {
    this.repository = repository
  }
  create(body) {
    return this.repository.save(validate(createSchema, body))
  }
  list(query) {
    return this.repository.list(validate(searchSchema, query))
  }
  tags(query) {
    return this.repository.tags(validate(tagQuery, query))
  }
  get(id) {
    return this.repository.get(validate(idSchema, id))
  }
  update(id, body) {
    return this.repository.save(validate(patchSchema, body), validate(idSchema, id))
  }
  remove(id) {
    this.repository.remove(validate(idSchema, id))
  }
}
