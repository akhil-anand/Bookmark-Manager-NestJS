import {
  Controller,
  Inject,
  Body,
  Query,
  Param,
  Get,
  Post,
  Patch,
  Delete,
  HttpCode,
} from '@nestjs/common'
import { BookmarkService } from './bookmark.service.js'
export class BookmarkController {
  constructor(service) {
    this.service = service
  }
  create(input) {
    return this.service.create(input)
  }
  list(query) {
    return this.service.list(query)
  }
  tags(query) {
    return this.service.tags(query)
  }
  get(id) {
    return this.service.get(id)
  }
  update(id, input) {
    return this.service.update(id, input)
  }
  remove(id) {
    this.service.remove(id)
  }
}
// Native JavaScript calls the Nest decorators directly without a compilation step.
Controller()(BookmarkController)
Inject(BookmarkService)(BookmarkController, undefined, 0)
const proto = BookmarkController.prototype
function route(method, handler, ...parameters) {
  method(proto, handler, Object.getOwnPropertyDescriptor(proto, handler))
  parameters.forEach((decorator, index) => decorator(proto, handler, index))
}
route(Post('bookmarks'), 'create', Body())
route(Get('bookmarks'), 'list', Query())
route(Get('tags'), 'tags', Query())
route(Get('bookmarks/:id'), 'get', Param('id'))
route(Patch('bookmarks/:id'), 'update', Param('id'), Body())
route(Delete('bookmarks/:id'), 'remove', Param('id'))
HttpCode(204)(proto, 'remove', Object.getOwnPropertyDescriptor(proto, 'remove'))
