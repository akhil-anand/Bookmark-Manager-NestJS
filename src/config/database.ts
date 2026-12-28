import { DatabaseSync } from 'node:sqlite'
export class Store extends DatabaseSync {
  constructor(path: string) {
    super(path)
    this.function('fold', { deterministic: true }, (value) =>
      String(value).normalize().toLowerCase(),
    )
    this.exec(`
 PRAGMA foreign_keys=ON;
 PRAGMA busy_timeout=3000;
 PRAGMA journal_mode=WAL;
 CREATE TABLE IF NOT EXISTS bookmarks(
 id TEXT PRIMARY KEY, title TEXT NOT NULL, url TEXT UNIQUE NOT NULL, description TEXT NOT NULL, createdAt TEXT NOT NULL
 ) STRICT;
 CREATE TABLE IF NOT EXISTS tags(
 id INTEGER PRIMARY KEY, name TEXT UNIQUE NOT NULL
 ) STRICT;
 CREATE TABLE IF NOT EXISTS bookmark_tags(
 bookmark_id TEXT NOT NULL REFERENCES bookmarks(id) ON DELETE CASCADE,
 tag_id INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
 PRIMARY KEY(bookmark_id,tag_id)
 ) WITHOUT ROWID;
 CREATE TABLE IF NOT EXISTS folders(
 id TEXT PRIMARY KEY,name TEXT NOT NULL,parentId TEXT REFERENCES folders(id) ON DELETE CASCADE,depth INTEGER NOT NULL CHECK(depth BETWEEN 1 AND 16)
 ) STRICT;
 CREATE TABLE IF NOT EXISTS folder_items(
 folder TEXT NOT NULL REFERENCES folders(id) ON DELETE CASCADE,
 bookmark TEXT NOT NULL REFERENCES bookmarks(id) ON DELETE CASCADE,
 PRIMARY KEY(folder,bookmark)
 ) WITHOUT ROWID;
 CREATE INDEX IF NOT EXISTS tagged ON bookmark_tags(tag_id,bookmark_id);
 `)
  }
  transaction<T>(work: () => T): T {
    this.exec('BEGIN IMMEDIATE')
    try {
      const result = work()
      this.exec('COMMIT')
      return result
    } catch (error) {
      this.exec('ROLLBACK')
      throw error
    }
  }
  onModuleDestroy() {
    this.close()
  }
}
