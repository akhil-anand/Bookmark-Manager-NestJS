# Bookmark Manager internals

The [entry point](src/server.ts) validates startup settings. [Nest](src/app.ts) registers the controller and injects the service and repository on the Express adapter. The health check queries SQLite. Swagger and health routes are public.

## Bookmark request flow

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

## Bookmark and tag relationships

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

The [schema](src/config/database.ts) uses a composite primary key so a tag can appear only once per bookmark. A shared tag survives deletion of either bookmark until its last link disappears.

The [repository](src/modules/bookmarks/bookmark.repository.ts) uses parameterized SQL. The search term is a literal substring. Tag filtering requires the whole normalized name. A result must satisfy both filters when both are supplied.

To change a bookmark, the service validates the supplied fields. The repository reads the existing row inside a write transaction, merges the changes and checks URL uniqueness. If tags were supplied, it replaces the associations and removes orphan tags. Any error rolls back the entire change.
