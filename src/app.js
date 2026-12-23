import 'reflect-metadata'
import { Module } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { ExpressAdapter } from '@nestjs/platform-express'
import express from 'express'
import swagger from 'swagger-ui-express'
import { spec } from './docs/swagger.js'
import { Store } from './config/database.js'
import { ErrorFilter } from './common/errors/filter.js'
import { mountHttp } from './common/middleware/http.js'
import { BookmarkController } from './modules/bookmarks/bookmark.controller.js'
import { BookmarkService } from './modules/bookmarks/bookmark.service.js'
import { BookmarkRepository } from './modules/bookmarks/bookmark.repository.js'

export async function createApp(env) {
  class AppModule {}
  Module({
    controllers: [BookmarkController],
    providers: [
      { provide: Store, useFactory: () => new Store(env.DB_PATH) },
      {
        provide: BookmarkRepository,
        inject: [Store],
        useFactory: (db) => new BookmarkRepository(db),
      },
      {
        provide: BookmarkService,
        inject: [BookmarkRepository],
        useFactory: (repo) => new BookmarkService(repo),
      },
    ],
  })(AppModule)
  const server = express()
  const app = await NestFactory.create(AppModule, new ExpressAdapter(server), {
    logger: false,
    abortOnError: false,
    bodyParser: false,
  })
  mountHttp(server, env)
  server.use(express.json({ limit: '32kb' }))
  server.get('/health', (req, res) => {
    app.get(Store).prepare('SELECT id FROM bookmarks LIMIT 1').get()
    res.json({ status: 'ok' })
  })
  server.get('/openapi.json', (req, res) => res.json(spec))
  server.use('/docs', swagger.serve, swagger.setup(spec))
  app.useGlobalFilters(new ErrorFilter())
  app.enableShutdownHooks()
  await app.init()
  return app
}
