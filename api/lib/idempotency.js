import { reject, rawJSON, errorBody } from './http.js';
const statement = (db, sql, args = []) => db.prepare(sql).bind(...args);
const id = () => crypto.randomUUID();
function canonical(value) {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (value !== null && typeof value === 'object') {
    return '{' + Object.keys(value).sort().map(k => JSON.stringify(k) + ':' + canonical(value[k])).join(',') + '}';
  }
  return JSON.stringify(value);
}
// One D1 batch atomically claims a key, gates mutations by owner, and stores the response.
// Defaults and the transfer helpers preserve the v1 contract.
class Write {
  constructor(db, workspaceId, path, key, body, now, { table = 'idempotency', scopeColumn = 'workspace_id', method = 'POST', epoch = false } = {}) {
    if (!/^[a-z_]+$/.test(table) || !/^[a-z_]+$/.test(scopeColumn) || !['POST', 'PATCH', 'DELETE'].includes(method)) throw new Error('Invalid write configuration');
    this.table = table; this.scopeColumn = scopeColumn; this.method = method;
    this.db = db;
    this.workspaceId = workspaceId;
    this.path = path;
    this.key = key;
    this.body = canonical(body);
    this.owner = id();
    this.scope = [workspaceId, path, key, this.owner];
    this.where = `${scopeColumn} = ? AND method = '${method}' AND path = ? AND request_key = ? AND owner = ? AND http_status IS NULL`;
    this.gate = `EXISTS (SELECT 1 FROM ${this.table} WHERE ${this.where})`;
    this.operations = [statement(db, `INSERT INTO ${this.table}
      (${scopeColumn}, method, path, request_key, request_body, owner, created_at)
      VALUES (?, '${method}', ?, ?, ?, ?, ?) ON CONFLICT(${scopeColumn}, method, path, request_key) DO NOTHING`,
      [workspaceId, path, key, this.body, this.owner, epoch ? now : new Date(now).toISOString()])];
  }
  lookup() {
    return statement(this.db, `SELECT request_body, http_status, response FROM ${this.table}
      WHERE ${this.scopeColumn} = ? AND method = '${this.method}' AND path = ? AND request_key = ?`,
      [this.workspaceId, this.path, this.key]);
  }
  replay(row) {
    if (!row) return null;
    if (row.request_body !== this.body) reject(409, 'Khóa chống lặp đã được dùng với nội dung khác.');
    if (row.http_status === null || row.response === null) reject(409, 'Yêu cầu đang xử lý, hãy thử lại cùng khóa.');
    return rawJSON(row.response, row.http_status);
  }
  fail(status, message, predicate, args = []) {
    this.operations.push(statement(this.db, `UPDATE ${this.table} SET http_status = ?, response = ?
      WHERE ${this.where} AND (${predicate})`, [status, errorBody(message), ...this.scope, ...args]));
  }
  mutate(sql, args = []) {
    this.operations.push(statement(this.db, `${sql} AND ${this.gate}`, [...args, ...this.scope]));
  }
  async finish(status, responseSQL, args = []) {
    this.operations.push(statement(this.db, `UPDATE ${this.table} SET http_status = ?, response = (${responseSQL})
      WHERE ${this.where}`, [status, ...args, ...this.scope]));
    this.operations.push(this.lookup());
    const results = await this.db.batch(this.operations);
    const row = results[results.length - 1].results[0];
    if (!row) throw new Error('Missing committed response');
    return this.replay(row);
  }
  requireTransfer(transferId) {
    this.fail(404, 'Không tìm thấy hồ sơ.',
      'NOT EXISTS (SELECT 1 FROM transfers WHERE workspace_id = ? AND id = ?)', [this.workspaceId, transferId]);
  }
  transferResult(transferId, assessment = true, status = 200) {
    return this.finish(status, `SELECT json_object('id', t.id, 'status', t.status, 'balance', w.balance
      ${assessment ? ", 'assessment', json(t.assessment_json)" : ''})
      FROM transfers t JOIN workspaces w ON w.id = t.workspace_id WHERE t.workspace_id = ? AND t.id = ?`,
      [this.workspaceId, transferId]);
  }
}

export { Write, canonical };
