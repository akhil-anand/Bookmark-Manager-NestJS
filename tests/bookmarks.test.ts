import test, { type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import request from 'supertest'
import { createApp } from '../src/app.js'
import { readEnvironment } from '../src/config/environment.js'
import { Store } from '../src/config/database.js'

const first = {
  title: 'NestJS Guide',
  url: 'https://docs.nestjs.com',
  tags: [' Docs ', 'DOCS', 'node'],
  description: 'Café 100%',
}
const second = { title: 'API', url: 'https://nodejs.org/api', tags: ['docs', 'runtime'] }
async function setup(t: TestContext, options: Record<string, unknown> = {}) {
  const app = await createApp(
    readEnvironment({ LOG_LEVEL: 'silent', DB_PATH: ':memory:', ...options }),
  )
  t.after(() => app.close())
  return { api: request(app.getHttpServer()), db: app.get(Store) }
}
test('startup settings protect public listeners', () => {
  assert.equal(readEnvironment({}).PORT, 3000)
  for (const env of [
    { PORT: 65536 },
    { HOST: '0.0.0.0' },
    { NODE_ENV: 'production' },
    { API_TOKEN: 'short' },
    { CORS_ORIGIN: '*' },
    { RATE_LIMIT: 0 },
  ])
    assert.throws(() => readEnvironment(env))
})
test('production token, request limits, security headers and Swagger', async (t) => {
  const token = randomBytes(32).toString('hex')
  const origin = 'https://example.org'
  const { api } = await setup(t, {
    NODE_ENV: 'production',
    API_TOKEN: token,
    CORS_ORIGIN: origin,
    RATE_LIMIT: 3,
  })
  await api
    .get('/health')
    .set('Origin', origin)
    .expect(200, { status: 'ok' })
    .expect('Access-Control-Allow-Origin', origin)
    .expect('X-Content-Type-Options', 'nosniff')
  await api.get('/docs/').expect(200)
  const { body } = await api.get('/openapi.json').expect(200)
  assert.equal(body.paths['/bookmarks'].get.parameters.length, 4)
  await api.get('/bookmarks').expect(401)
  await api.get('/tags').set('Authorization', 'Bearer wrong').expect(401)
  await api
    .get('/bookmarks')
    .set('Authorization', 'Bearer ' + token)
    .expect(200, [])
  await api
    .get('/tags')
    .set('Authorization', 'Bearer ' + token)
    .expect(429)
})
test('bookmarks share tags and edits remove only unused associations', async (t) => {
  const { api, db } = await setup(t)
  const a = (await api.post('/bookmarks').send(first).expect(201)).body
  assert.deepEqual(a.tags, ['docs', 'node'])
  assert.equal(a.url, first.url + '/')
  const b = (await api.post('/bookmarks').send(second).expect(201)).body
  await api.get('/tags').expect(200, [
    { name: 'docs', count: 2 },
    { name: 'node', count: 1 },
    { name: 'runtime', count: 1 },
  ])
  await api.get('/tags?limit=1&offset=1').expect(200, [{ name: 'node', count: 1 }])
  const path = '/bookmarks/' + a.id
  await api.get(path).expect(200, a)
  await api
    .patch(path)
    .send({ title: 'Changed' })
    .expect(200, { ...a, title: 'Changed' })
  await api
    .patch(path)
    .send({ tags: ['node', 'js'] })
    .expect(200)
  await api.get('/bookmarks?tag=docs').expect(200, [b])
  await api.patch(path).send({ tags: [] }).expect(200)
  await api.get('/tags').expect(200, [
    { name: 'docs', count: 1 },
    { name: 'runtime', count: 1 },
  ])
  await api.delete('/bookmarks/' + b.id).expect(204)
  await api.get('/tags').expect(200, [])
  assert.equal(db.prepare('SELECT count(*) AS n FROM tags').get()?.n, 0)
  await api.delete(path).expect(204)
  await api.delete(path).expect(404)
  await api.get(path).expect(404)
})
test('literal search, tag filters, Unicode and paging', async (t) => {
  const { api } = await setup(t)
  const a = (await api.post('/bookmarks').send(first).expect(201)).body
  const b = (await api.post('/bookmarks').send(second).expect(201)).body
  for (const q of ['guide', 'CAFÉ', '100%', '%', 'docs.nestjs'])
    await api.get('/bookmarks').query({ q }).expect(200, [a])
  await api.get('/bookmarks?q=run').expect(200, [b])
  await api.get('/bookmarks?q=node&tag=DoCs').expect(200, [b, a])
  await api.get('/bookmarks?tag=doc').expect(200, [])
  await api.get('/bookmarks?limit=1&offset=1').expect(200, [a])
  await api.get('/bookmarks').query({ q: "' OR 1=1 --" }).expect(200, [])
})
test('duplicate and failed updates roll back without changing the original', async (t) => {
  const { api, db } = await setup(t)
  const a = (await api.post('/bookmarks').send(first).expect(201)).body
  await api
    .post('/bookmarks')
    .send({ ...first, url: a.url })
    .expect(409)
  await api.post('/bookmarks').send(second).expect(201)
  const path = '/bookmarks/' + a.id
  await api.patch(path).send(second).expect(409)
  db.exec(
    "CREATE TRIGGER reject_link BEFORE INSERT ON bookmark_tags BEGIN SELECT RAISE(ABORT,'internal failure'); END",
  )
  await api
    .patch(path)
    .send({ title: 'Lose me', tags: ['oops'] })
    .expect(500, { error: 'Internal server error' })
  await api.get(path).expect(200, a)
})
test('invalid input is rejected', async (t) => {
  const { api } = await setup(t)
  for (const data of [
    { title: ' ' },
    { url: 'file:///bad' },
    { url: 'https://user:pass@example.org' },
    { tags: [''] },
    { tags: Array(21).fill('a') },
    { extra: 1 },
  ])
    await api
      .post('/bookmarks')
      .send({ ...first, ...data })
      .expect(400)
  await api.post('/bookmarks').type('json').send('{').expect(400)
  await api
    .post('/bookmarks')
    .send({ description: 'x'.repeat(34000) })
    .expect(413)
  await api.get('/bookmarks/not-an-id').expect(400)
  await api
    .patch('/bookmarks/' + randomUUID())
    .send({})
    .expect(400)
  await api.get('/bookmarks?limit=101').expect(400)
  await api.get('/tags?q=unknown').expect(400)
})
test('SQLite persists across application restarts', async (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'bookmark-test-'))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  const DB_PATH = join(directory, 'library.sqlite')
  const app = await createApp(readEnvironment({ LOG_LEVEL: 'silent', DB_PATH }))
  let saved
  try {
    saved = (
      await request(app.getHttpServer())
        .post('/bookmarks')
        .send({ title: 'Home', url: 'https://example.org' })
        .expect(201)
    ).body
  } finally {
    await app.close()
  }
  const reopened = await createApp(readEnvironment({ LOG_LEVEL: 'silent', DB_PATH }))
  const api = request(reopened.getHttpServer())
  try {
    await api.get('/bookmarks').expect(200, [saved])
  } finally {
    await reopened.close()
  }
})

test('nested folder deletion preserves linked bookmarks', async (t) => {
  const { api } = await setup(t)
  const item = (await api.post('/bookmarks').send(first).expect(201)).body as { id: string }
  const root = (await api.post('/folders').send({ name: 'root' }).expect(201)).body as {
    id: string
  }
  await api
    .post('/folders')
    .send({ name: 'child', parentId: root.id, bookmarkIds: [item.id] })
    .expect(201)
  await api
    .post('/folders')
    .send({ name: 'invalid', bookmarkIds: [randomUUID()] })
    .expect(404)
  const tree = (await api.get('/folders').expect(200)).body as {
    children: { children: { id: string }[] }[]
  }[]
  assert.equal(tree.length, 1)
  assert.equal(tree[0]?.children[0]?.children[0]?.id, item.id)
  await api.delete('/folders/' + root.id).expect(204)
  await api.get('/folders').expect(200, [])
  await api.get('/bookmarks/' + item.id).expect(200)
})
