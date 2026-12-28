import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common'
import { BookmarkService } from './bookmark.service.js'

@Controller()
export class BookmarkController {
  constructor(private readonly service: BookmarkService) {}
  @Post('folders')
  createFolder(@Body() body: unknown) {
    return this.service.createFolder(body)
  }
  @Get('folders')
  tree() {
    return this.service.tree()
  }
  @Delete('folders/:id')
  @HttpCode(204)
  deleteFolder(@Param('id') id: string) {
    this.service.deleteFolder(id)
  }
  @Post('bookmarks')
  create(@Body() input: unknown) {
    return this.service.create(input)
  }
  @Get('bookmarks')
  list(@Query() query: unknown) {
    return this.service.list(query)
  }
  @Get('tags')
  tags(@Query() query: unknown) {
    return this.service.tags(query)
  }
  @Get('bookmarks/:id')
  get(@Param('id') id: string) {
    return this.service.get(id)
  }
  @Patch('bookmarks/:id')
  update(@Param('id') id: string, @Body() input: unknown) {
    return this.service.update(id, input)
  }
  @Delete('bookmarks/:id')
  @HttpCode(204)
  remove(@Param('id') id: string) {
    this.service.remove(id)
  }
}
