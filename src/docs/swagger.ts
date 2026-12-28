import swaggerJsdoc from 'swagger-jsdoc'
import { fileURLToPath } from 'node:url'

const fields = {
  title: { type: 'string', minLength: 1, maxLength: 200 },
  url: { type: 'string', format: 'uri', maxLength: 2048 },
  description: { type: 'string', maxLength: 2000 },
  tags: { type: 'array', maxItems: 20, items: { type: 'string', minLength: 1, maxLength: 40 } },
}
const pagination = ['limit', 'offset'].map((name) => ({
  name,
  in: 'query',
  schema: {
    type: 'integer',
    minimum: name === 'limit' ? 1 : 0,
    default: name === 'limit' ? 20 : 0,
    ...(name === 'limit' && { maximum: 100 }),
  },
}))
export const spec = swaggerJsdoc({
  failOnErrors: true,
  apis: [fileURLToPath(import.meta.url).replaceAll('\\', '/')],
  definition: {
    openapi: '3.0.3',
    info: {
      title: 'Bookmark Manager',
      version: '1.0.0',
      description: 'One shared library. Use Authorize when API_TOKEN is set.',
    },
    security: [{ bearer: [] }],
    components: {
      securitySchemes: { bearer: { type: 'http', scheme: 'bearer' } },
      schemas: {
        Create: {
          type: 'object',
          additionalProperties: false,
          required: ['title', 'url'],
          properties: fields,
        },
        Edit: { type: 'object', additionalProperties: false, minProperties: 1, properties: fields },
        Bookmark: {
          type: 'object',
          properties: {
            ...fields,
            id: { type: 'string', format: 'uuid' },
            createdAt: { type: 'string', format: 'date-time' },
          },
        },
      },
      responses: {
        Bookmark: {
          description: 'Saved bookmark',
          content: { 'application/json': { schema: { $ref: '#/components/schemas/Bookmark' } } },
        },
      },
    },
  },
})
/**
 * @openapi
 * /health:
 *   get:
 *     summary: Check SQLite connectivity
 *     security: []
 *     responses:
 *       200: {description: Ready}
 * /bookmarks:
 *   get:
 *     summary: Search title, description, URL and tags, newest first
 *     parameters:
 *       - {name: q, in: query, schema: {type: string}}
 *       - {name: tag, in: query, description: Exact tag match, schema: {type: string}}
 *     responses:
 *       200:
 *         description: Matching bookmarks
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items: {$ref: '#/components/schemas/Bookmark'}
 *   post:
 *     summary: Save an HTTP or HTTPS URL
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: {$ref: '#/components/schemas/Create'}
 *           example: {title: NestJS, url: 'https://docs.nestjs.com/', tags: [node, docs]}
 *     responses:
 *       201: {$ref: '#/components/responses/Bookmark'}
 *       409: {description: URL already saved}
 * /bookmarks/{id}:
 *   parameters:
 *     - {name: id, in: path, required: true, schema: {type: string, format: uuid}}
 *   get:
 *     summary: Read one bookmark
 *     responses:
 *       200: {$ref: '#/components/responses/Bookmark'}
 *   patch:
 *     summary: Edit fields and optionally replace tags
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: {$ref: '#/components/schemas/Edit'}
 *     responses:
 *       200: {$ref: '#/components/responses/Bookmark'}
 *       409: {description: URL already saved}
 *   delete:
 *     summary: Remove the bookmark and unused tags
 *     responses:
 *       204: {description: Deleted}
 * /folders:
 *   get:
 *     summary: Read nested folders and bookmarks
 *     responses:
 *       200: {description: Folder tree}
 *   post:
 *     summary: Create a folder with optional parent and bookmarks
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: {type: object, required: [name], properties: {name: {type: string}, parentId: {type: string, format: uuid}, bookmarkIds: {type: array, items: {type: string, format: uuid}}}}
 *     responses:
 *       201: {description: Folder created}
 * /folders/{id}:
 *   delete:
 *     summary: Remove a subtree and keep its bookmarks
 *     parameters:
 *       - {name: id, in: path, required: true, schema: {type: string, format: uuid}}
 *     responses:
 *       204: {description: Removed}
 * /tags:
 *   get:
 *     summary: List tags and bookmark counts
 *     responses:
 *       200:
 *         description: Alphabetical tag counts
 *         content:
 *           application/json:
 *             example: [{name: docs, count: 2}]
 */
for (const path of ['/bookmarks', '/tags']) {
  const get = (spec as { paths: Record<string, { get: { parameters?: unknown[] } }> }).paths[path]
    .get
  get.parameters = [...(get.parameters ?? []), ...pagination]
}
