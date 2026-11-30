const BODY_LIMIT = 16384;
class HttpError extends Error {
  constructor(status, message, details = {}) { super(message); this.status = status; this.details = details; }
}
const reject = (status, message, details) => { throw new HttpError(status, message, details); };
const errorBody = message => JSON.stringify({ error: message });
function rawJSON(body, status = 200, extra = {}) {
  return new Response(body, { status, headers: {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...extra,
  } });
}
const json = (value, status = 200, headers) => rawJSON(JSON.stringify(value), status, headers);
function shape(value, keys) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).length !== keys.length ||
      !keys.every(k => Object.prototype.hasOwnProperty.call(value, k))) {
    reject(400, 'Dữ liệu thiếu trường hoặc có trường không được phép.');
  }
}
function member(value, allowed) {
  if (!allowed.includes(value)) reject(400, 'Giá trị không hợp lệ.');
}
async function readJSON(request) {
  if ((request.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase() !== 'application/json') {
    reject(400, 'Yêu cầu Content-Type application/json.');
  }
  if (Number(request.headers.get('Content-Length')) > BODY_LIMIT) reject(413, 'Nội dung quá lớn.');
  const reader = request.body?.getReader();
  if (!reader) reject(400, 'Thiếu nội dung JSON.');
  const chunks = [];
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > BODY_LIMIT) {
        await reader.cancel();
        reject(413, 'Nội dung quá lớn.');
      }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  let parsed;
  try { parsed = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)); }
  catch { reject(400, 'Nội dung JSON không hợp lệ.'); }
  // Giới hạn độ sâu để canonical không làm tràn ngăn xếp.
  const pending = [[parsed, 0]];
  while (pending.length) {
    const [value, depth] = pending.pop();
    if (depth > 12) reject(400, 'Dữ liệu lồng quá sâu.');
    if (value && typeof value === 'object') {
      for (const child of Object.values(value)) pending.push([child, depth + 1]);
    }
  }
  return parsed;
}
function checkRequest(request, url = new URL(request.url)) {
  const method = request.method;
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))) {
    reject(403, 'Vui lòng sử dụng HTTPS.');
  }
  if (['POST', 'PATCH', 'DELETE'].includes(method) && request.headers.has('Origin') && request.headers.get('Origin') !== url.origin) {
    reject(403, 'Nguồn yêu cầu không được phép.');
  }
}
export { HttpError, reject, errorBody, rawJSON, json, shape, member, readJSON, checkRequest };
