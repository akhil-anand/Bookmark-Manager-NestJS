# Bookmark Manager

Save URLs in one shared library, assign multiple tags to each bookmark and search across titles, URLs, descriptions and tags. NestJS runs on Express with strict TypeScript compiled to ES modules, Node.js 24 and SQLite.

## Start locally

Run from the project root in Bash with Node.js 24 or newer.

```bash
npm ci
npm run dev
```

Open [Swagger UI](http://127.0.0.1:3000/docs/) or [the OpenAPI document](http://127.0.0.1:3000/openapi.json). For a single run use `npm start`. To read structured logs in development use `npm run dev | npx pino-pretty`.

Local development binds to loopback by default. Without a token anyone who can reach the listener can read or change the library. Set API_TOKEN for private data. Production and non-loopback listeners require it.

## Try the API

Run these examples in a second Bash shell against the default local server. The server stores the URL without fetching it.

```bash
base=http://127.0.0.1:3000
curl -fsS --json '{"title":"NestJS docs","url":"https://docs.nestjs.com","description":"Controllers and modules","tags":["Node","docs","Docs"]}' "$base/bookmarks"
curl -fsS "$base/bookmarks?q=controllers&tag=docs"
curl -fsS "$base/tags"
```

The result has two tags, `docs` and `node`. Copy the returned UUID into the following example. Updating tags replaces all associations for that bookmark. Omit tags to preserve them or send an empty array to clear them.

```bash
id=REPLACE_WITH_UUID
curl -fsS -X PATCH --json '{"tags":["docs","backend"]}' "$base/bookmarks/$id"
curl -fsS "$base/bookmarks/$id"
curl -fsS -X DELETE "$base/bookmarks/$id"
```

| Endpoint              | Behavior                                                            |
| --------------------- | ------------------------------------------------------------------- |
| POST /bookmarks       | Save a bookmark and return 201 with its UUID and UTC creation time. |
| GET /bookmarks        | Return matching bookmarks newest first.                             |
| GET /bookmarks/:id    | Read one bookmark.                                                  |
| PATCH /bookmarks/:id  | Edit one or more fields atomically.                                 |
| DELETE /bookmarks/:id | Remove a bookmark and unused tags. Return 204.                      |
| GET /tags             | List tag names and bookmark counts alphabetically.                  |
| GET /health           | Verify the bookmarks table is readable.                             |

Both lists support `limit` (1–100, default 20) and `offset` (default 0). On /bookmarks, `q` matches a literal substring ignoring case. A percent sign matches a percent sign. The `tag` filter matches the full tag name. Combine the two to narrow results.

A title is required and limited to 200 characters. URLs must use HTTP or HTTPS without embedded credentials and fit within 2,048 characters. The normalized URL must be unique. Descriptions are optional up to 2,000 characters. Each bookmark accepts up to 20 tags of 1–40 characters. Tags are trimmed, normalized, lowercased and deduplicated.

Invalid requests return 400, invalid credentials 401, missing bookmarks 404, duplicate URLs 409, JSON bodies over 32 KB 413 and excessive requests 429. Unexpected failures return 500 with a generic message.

## Backend flow

Edit [BACKEND_FLOW.md](BACKEND_FLOW.md) and run `npm run docs:generate` to update these diagrams. CI checks that they match.

<!-- BACKEND_FLOW:START -->

### Bookmark request flow

```mermaid
flowchart TD
  A[Client] --> B[Express logging, security headers and CORS]
  B --> C{Within IP limit?}
  C -->|No| D[429 Too many requests]
  C -->|Yes| E{Token accepted or local access enabled?}
  E -->|No| F[401 Unauthorized]
  E -->|Yes| G[Nest controller and service]
  G --> H{Valid input?}
  H -->|No| I[400 Bad request]
  H -->|Yes| J{Operation}
  J -->|GET| K[Find by ID, search or list tag counts]
  K --> L[(SQLite)]
  L --> M[200 Results or 404 for missing ID]
  J -->|POST, PATCH or DELETE| N[Begin transaction]
  N --> O[Save or remove bookmark and update tag links]
  O -->|Success| P[Commit and return 201, 200 or 204]
  O -->|Error| Q[Roll back and return safe error]
```

### Bookmark and tag relationships

```mermaid
erDiagram
    BOOKMARKS ||--o{ BOOKMARK_TAGS : has
    TAGS ||--o{ BOOKMARK_TAGS : labels
    BOOKMARKS {
      text id PK
      text title
      text url UK
      text description
      text createdAt
    }
    TAGS {
      integer id PK
      text name UK
    }
    BOOKMARK_TAGS {
      text bookmark_id PK,FK
      integer tag_id PK,FK
    }
```

<!-- BACKEND_FLOW:END -->

## Configuration and Docker

Set environment variables or copy `.env.example` to `.env` for local overrides. Keep secrets and database files out of Git. Swagger and health checks are public. In Swagger, select **Authorize** and enter the raw token. Every token holder has full access to the same library.

| Variable    | Default and use                                                                                       |
| ----------- | ----------------------------------------------------------------------------------------------------- |
| HOST        | 127.0.0.1 on the host. Docker listens internally on 0.0.0.0.                                          |
| PORT        | 3000 locally or the Compose host port.                                                                |
| DB_PATH     | bookmarks.sqlite locally. Docker uses /data/bookmarks.sqlite.                                         |
| API_TOKEN   | Random 32–256 character token using letters, digits, underscores and hyphens. Required in production. |
| NODE_ENV    | development locally, production in Docker.                                                            |
| CORS_ORIGIN | Cross-origin browser access disabled by default. Set one exact HTTP(S) origin without trailing slash. |
| RATE_LIMIT  | 120 requests per minute per IP shared across bookmark and tag routes.                                 |
| LOG_LEVEL   | info by default. Also supports silent, debug, warn and error.                                         |

Stop the local server before reusing port 3000. The example creates an ephemeral token for the current shell. Use a secret manager and a stable token for deployment.

```bash
export API_TOKEN=$(openssl rand -hex 32)
docker compose up --build --wait
curl -fsS http://127.0.0.1:3000/health
curl -fsS -H "Authorization: Bearer $API_TOKEN" http://127.0.0.1:3000/bookmarks
docker compose down
```

Compose keeps data in a named volume. Use one instance and persistent storage. Back up SQLite with a WAL-aware backup method. Use TLS at the network boundary and configure trusted proxy addresses before relying on per-client IP limits behind a proxy. Rate limits live in process memory. Nest handles SIGINT and SIGTERM and closes SQLite on shutdown.

## Checks and delivery

```bash
npm run lint
npm run format:check
npm test
npm run coverage
npm run audit:deps
```

Use `npm run lint:fix` and `npm run format` for automatic fixes, or `npm run test:watch` to rerun tests on changes. Husky runs lint-staged before commits and checks coverage before pushes. Coverage enforces 90% minimums for lines, branches and functions on loaded application files under `dist/src`. The standalone entry point is tested separately in Docker.

CI disables hooks on pushes and pull requests targeting main. It checks documentation, lint, formatting, tests, coverage and high or critical dependency advisories. It uploads coverage.info as LCOV and builds and health-checks the Docker image. Only successful main pushes publish the tested image to GHCR with the commit SHA and latest tags. Dependabot checks npm and GitHub Actions weekly.

## Dependency setup

Use `npm ci` for this checkout. These Bash commands describe the package selections for a fresh project with the same scripts and configuration. The scoped glob override addresses advisories in the Swagger dependency tree. Reassess it when upgrading swagger-jsdoc.

```bash
npm pkg set overrides.swagger-jsdoc.glob=^15.0.10
npm install @nestjs/common@11 @nestjs/core@11 @nestjs/platform-express@11 reflect-metadata rxjs tslib
npm install express@5 cors helmet express-rate-limit zod swagger-ui-express swagger-jsdoc pino pino-http
npm install -D eslint@10 @eslint/js@10 globals prettier eslint-config-prettier husky@9 lint-staged supertest pino-pretty
npm install -D typescript@5 typescript-eslint tsc-watch @types/node@24 @types/express@5 @types/cors @types/swagger-ui-express @types/swagger-jsdoc @types/supertest
npm run prepare
```

| Packages                                 | Purpose                                                                                      |
| ---------------------------------------- | -------------------------------------------------------------------------------------------- |
| @nestjs/core, @nestjs/common             | Application lifecycle, dependency injection, routing decorators and HTTP exceptions          |
| @nestjs/platform-express, express        | Nest adapter, routing and JSON parsing                                                       |
| reflect-metadata, rxjs                   | Runtime metadata and observable support used by Nest                                         |
| cors, helmet, express-rate-limit         | Browser access policy, security headers and request limits                                   |
| zod                                      | Request and environment validation                                                           |
| swagger-jsdoc, swagger-ui-express        | Generate OpenAPI from annotations and serve interactive docs                                 |
| pino, pino-http, pino-pretty             | Structured startup and request logs and readable local output                                |
| eslint, @eslint/js, globals              | JavaScript linting, recommended rules and Node global definitions                            |
| prettier, eslint-config-prettier         | Formatting and disabling conflicting ESLint rules                                            |
| husky, lint-staged                       | Git hooks and checks on staged files                                                         |
| supertest                                | HTTP integration tests against the Nest application                                          |
| typescript, tsc-watch, typescript-eslint | Compile the application and tests, restart after edits and lint TypeScript                   |
| tslib, @types packages                   | Shared compiler helpers and type declarations for Node, Express, CORS, Swagger and Supertest |

Node supplies SQLite, cryptography, test assertions, coverage, watch mode and environment loading. The [controller](src/modules/bookmarks/bookmark.controller.ts) uses NestJS decorators and constructor injection. Run `npm run build` to compile the app and tests. `npm start` builds and runs `dist/src/server.js`. The production image contains compiled application code and runtime dependencies.

## Search specifications

```mermaid
flowchart LR
  TextMatch --> AND
  ExactTag --> AND --> Query --> Page
```

Try `GET /bookmarks?q=node&tag=docs`. The text specification searches titles, descriptions, URLs and tag names. The tag specification requires an exact match. The repository combines active predicates before pagination and binds all values. Substring search can still scan many rows.

## Composite folders

```mermaid
flowchart LR
  RootFolder --> Subfolder --> Bookmark
  RootFolder --> AnotherBookmark
```

Create a root with `POST /folders` and `{"name":"Engineering"}`. Use its ID in a second request with `{"name":"APIs","parentId":"<folder UUID>","bookmarkIds":["<bookmark UUID>"]}`. Read the complete tree with `GET /folders`. Folders have children and bookmarks are leaves. A bookmark can appear in several folders. Deleting a subtree with `DELETE /folders/{id}` preserves the underlying bookmarks. Nesting is limited to 16 levels.
