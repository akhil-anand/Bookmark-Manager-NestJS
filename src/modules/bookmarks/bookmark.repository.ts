import { Store } from '../../config/database.js'
import type { BookmarkInput, BookmarkPatch, Search, Page } from '../../common/utils/validation.js'
import { z } from 'zod'
import { randomUUID } from 'node:crypto'
import { Injectable, ConflictException, NotFoundException } from '@nestjs/common'

const selectBookmarks = `SELECT b.*, (
 SELECT json_group_array(t.name ORDER BY t.name)
 FROM bookmark_tags bt JOIN tags t ON t.id=bt.tag_id WHERE bt.bookmark_id=b.id
 ) AS tags FROM bookmarks b`
const storedBookmark = z.object({
  id: z.string(),
  title: z.string(),
  url: z.string(),
  description: z.string(),
  createdAt: z.string(),
  tags: z.string().transform((raw) => z.array(z.string()).parse(JSON.parse(raw))),
})
type Bookmark = z.output<typeof storedBookmark>
function decode(row: unknown): Bookmark {
  return storedBookmark.parse(row)
}

type Folder = {
  kind: 'folder'
  id: string
  name: string
  children: (Folder | { kind: 'bookmark'; id: string; title: string; url: string })[]
}
@Injectable()
export class BookmarkRepository {
  constructor(private readonly db: Store) {}
  createFolder({
    name,
    parentId,
    bookmarkIds,
  }: {
    name: string
    parentId?: string
    bookmarkIds: string[]
  }) {
    return this.db.transaction(() => {
      const id = randomUUID()
      const parent = parentId
        ? this.db.prepare('SELECT depth FROM folders WHERE id=?').get(parentId)
        : undefined
      if (parentId && !parent) throw new NotFoundException('Folder not found')
      const depth = Number(parent?.depth ?? 0) + 1
      if (depth > 16) throw new ConflictException('Folder nesting limit reached')
      this.db.prepare('INSERT INTO folders VALUES(?,?,?,?)').run(id, name, parentId ?? null, depth)
      const add = this.db.prepare('INSERT INTO folder_items VALUES(?,?)')
      for (const bookmark of new Set(bookmarkIds)) {
        this.get(bookmark)
        add.run(id, bookmark)
      }
      return { id, name, parentId: parentId ?? null }
    })
  }
  deleteFolder(id: string) {
    if (!this.db.prepare('DELETE FROM folders WHERE id=?').run(id).changes)
      throw new NotFoundException('Folder not found')
  }
  tree() {
    const roots: Folder[] = []
    const nodes = new Map<string, Folder>()
    const rows = this.db
      .prepare(
        `SELECT f.id,f.name,f.parentId,b.id AS item,b.title,b.url FROM folders f
      LEFT JOIN folder_items i ON i.folder=f.id LEFT JOIN bookmarks b ON b.id=i.bookmark ORDER BY f.depth,f.rowid,b.rowid`,
      )
      .all()
    for (const row of rows) {
      const id = String(row.id)
      let node = nodes.get(id)
      if (!node) {
        node = { kind: 'folder', id, name: String(row.name), children: [] }
        nodes.set(id, node)
        if (row.parentId) nodes.get(String(row.parentId))?.children.push(node)
        else roots.push(node)
      }
      if (row.item)
        node.children.push({
          kind: 'bookmark',
          id: String(row.item),
          title: String(row.title),
          url: String(row.url),
        })
    }
    return roots
  }
  get(id: string) {
    const row = this.db.prepare(selectBookmarks + ' WHERE b.id=?').get(id)
    if (!row) throw new NotFoundException('Bookmark not found')
    return decode(row)
  }
  list({ q = '', tag = '', limit, offset }: Search) {
    const spec = and(q && textContains(q), tag && tagged(tag))
    const rows = this.db
      .prepare(selectBookmarks + spec.sql + ' ORDER BY b.rowid DESC LIMIT ? OFFSET ?')
      .all(...spec.args, limit, offset)
    return rows.map(decode)
  }
  tags({ limit, offset }: Page) {
    return this.db
      .prepare(
        `SELECT t.name, COUNT(*) AS count FROM tags t
 JOIN bookmark_tags bt ON bt.tag_id=t.id GROUP BY t.id ORDER BY t.name LIMIT ? OFFSET ?`,
      )
      .all(limit, offset)
  }
  save(...args: [BookmarkInput] | [BookmarkPatch, string]) {
    return this.db.transaction(() => {
      const next: Bookmark =
        args.length === 1
          ? { ...args[0], id: randomUUID(), createdAt: new Date().toISOString() }
          : { ...this.get(args[1]), ...args[0] }
      const input = args[0]
      if (this.db.prepare('SELECT 1 FROM bookmarks WHERE url=? AND id<>?').get(next.url, next.id)) {
        throw new ConflictException('URL already saved')
      }
      this.db
        .prepare(
          `INSERT INTO bookmarks(id,title,url,description,createdAt) VALUES(?,?,?,?,?)
 ON CONFLICT(id) DO UPDATE SET title=excluded.title,url=excluded.url,description=excluded.description`,
        )
        .run(next.id, next.title, next.url, next.description, next.createdAt)
      if (input.tags) this.replaceTags(next.id, input.tags)
      return this.get(next.id)
    })
  }
  private replaceTags(id: string, tags: string[]) {
    this.db.prepare('DELETE FROM bookmark_tags WHERE bookmark_id=?').run(id)
    const insert = this.db.prepare('INSERT INTO tags(name) VALUES(?) ON CONFLICT(name) DO NOTHING')
    const link = this.db.prepare('INSERT INTO bookmark_tags SELECT ?,id FROM tags WHERE name=?')
    for (const name of tags) {
      insert.run(name)
      link.run(id, name)
    }
    this.prune()
  }
  private prune() {
    this.db.exec(
      'DELETE FROM tags WHERE NOT EXISTS (SELECT 1 FROM bookmark_tags WHERE tag_id=tags.id)',
    )
  }
  remove(id: string) {
    this.db.transaction(() => {
      if (!this.db.prepare('DELETE FROM bookmarks WHERE id=?').run(id).changes)
        throw new NotFoundException('Bookmark not found')
      this.prune()
    })
  }
}

type Specification = { sql: string; args: string[] }
function and(...terms: (Specification | '')[]): Specification {
  const active = terms.filter((term): term is Specification => Boolean(term))
  return {
    sql: active.length ? ' WHERE ' + active.map((term) => '(' + term.sql + ')').join(' AND ') : '',
    args: active.flatMap((term) => term.args),
  }
}
const tags =
  'SELECT 1 FROM bookmark_tags bt JOIN tags t ON t.id=bt.tag_id WHERE bt.bookmark_id=b.id AND '
function tagged(tag: string) {
  return { sql: 'EXISTS(' + tags + 't.name=?)', args: [tag] }
}
function textContains(q: string) {
  return {
    sql:
      'instr(fold(b.title),fold(?)) OR instr(fold(b.description),fold(?)) OR instr(fold(b.url),fold(?)) OR EXISTS(' +
      tags +
      'instr(t.name,fold(?)))',
    args: [q, q, q, q],
  }
}
