import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

export function localDb(filename = ':memory:') {
  const db = new DatabaseSync(filename);
  if (!db.prepare("SELECT name FROM sqlite_master WHERE name='nhipan_schema'").get()) {
    db.exec(readFileSync(new URL('../drizzle/0000_init.sql', import.meta.url), 'utf8'));
    db.exec('CREATE TABLE nhipan_schema (version INTEGER)');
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
  return binding;
}
