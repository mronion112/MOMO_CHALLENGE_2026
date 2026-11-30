import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';

export function localDb(filename = ':memory:') {
  const db = new DatabaseSync(filename);
  try {
    db.exec('PRAGMA foreign_keys = ON');
    const directory = new URL('../drizzle/', import.meta.url);
    const migrations = readdirSync(directory).filter(name => /^\d+_.+\.sql$/.test(name)).sort();
    const { entries } = JSON.parse(readFileSync(new URL('meta/_journal.json', directory), 'utf8'));
    if (migrations.length !== entries.length || entries.some((entry, index) =>
      entry.idx !== index || migrations[index] !== `${entry.tag}.sql`)) {
      throw new Error('Migration files and journal must have the same ordered entries');
    }
    db.exec('BEGIN IMMEDIATE');
    const legacy = db.prepare("SELECT name FROM sqlite_master WHERE name='nhipan_schema'").get();
    db.exec('CREATE TABLE IF NOT EXISTS nhipan_schema (version INTEGER PRIMARY KEY NOT NULL)');
    // The old runner created an empty marker after applying 0000_init.sql.
    if (legacy && !db.prepare('SELECT 1 FROM nhipan_schema LIMIT 1').get()) {
      if (!db.prepare("SELECT name FROM sqlite_master WHERE name='workspaces'").get()) {
        throw new Error('Legacy schema marker exists without the v1 schema');
      }
      db.prepare('INSERT INTO nhipan_schema (version) VALUES (0)').run();
    }
    const applied = db.prepare('SELECT version FROM nhipan_schema ORDER BY version').all();
    if (applied.some((row, index) => row.version !== index || !entries[index])) {
      throw new Error('Local migration history is not a known prefix of the journal');
    }
    for (const entry of entries.slice(applied.length)) {
      db.exec(readFileSync(new URL(`${entry.tag}.sql`, directory), 'utf8'));
      db.prepare('INSERT INTO nhipan_schema (version) VALUES (?)').run(entry.idx);
    }
    db.exec('COMMIT');
  } catch (error) {
    if (db.isTransaction) db.exec('ROLLBACK');
    db.close();
    throw error;
  }
  function statement(sql, values = []) {
    const execute = () => {
      const query = db.prepare(sql);
      const before = db.prepare('SELECT total_changes() AS n').get().n;
      const results = query.all(...values);
      const changes = db.prepare('SELECT total_changes() AS n').get().n - before;
      return { results, success: true, meta: { changes } };
    };
    return {
      bind: (...args) => statement(sql, args),
      first: async key => { const row = execute().results[0]; return key ? row?.[key] ?? null : row ?? null; },
      run: async () => execute(),
      all: async () => execute(),
      execute
    };
  }
  const binding = { prepare: sql => statement(sql), async batch(statements) {
    db.exec('BEGIN');
    try { const result = statements.map(s => s.execute()); db.exec('COMMIT'); return result; }
    catch (error) { db.exec('ROLLBACK'); throw error; }
  }};
  binding.withSession = () => binding;
  binding.close = () => db.close();
  return binding;
}
