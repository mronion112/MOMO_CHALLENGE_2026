import { q, id, token, hash, cookie, setCookie, fields, pinInput, accountNumber, userView, accountView, audit, limit, reject, json, DAY, roleOf } from './common.js';
import { hashSecret, verifyLoginSecret, iterations, needsRehash, constantEqual } from './password.js';
import { COMMON_PASSWORDS } from './common-passwords.js';
import { cleanup } from './cleanup.js';

const LOGIN_ERROR = 'Tên đăng nhập hoặc mật khẩu không đúng.';
function usernameInput(value) {
  if (typeof value !== 'string' || !/^[a-z0-9_]{3,20}$/i.test(value)) reject(400, 'Tên đăng nhập phải gồm 3–20 chữ, số hoặc dấu gạch dưới.');
  return value.toLowerCase();
}
function passwordInput(value, username) {
  if (typeof value !== 'string' || [...value].length < 10 || value.length > 256 || value.toLowerCase() === username || COMMON_PASSWORDS.has(value.toLowerCase())) reject(400, 'Mật khẩu cần ít nhất 10 ký tự, khác tên đăng nhập và không phổ biến.');
}
const sessionStatement = async (ctx, userId, secret, sessionId) => q(ctx.db,
  'INSERT INTO sessions (id,user_id,token_hash,created_at,last_seen_at,expires_at) VALUES (?,?,?,?,?,?)',
  [sessionId, userId, await hash(secret), ctx.now, ctx.now, ctx.now + 900000]);
function signedIn(ctx, body, status, secret) {
  return json(body, status, {'Set-Cookie': setCookie(ctx.request, 'nhip_an_session', secret, 43200)});
}
export async function authenticate(ctx) {
  const secret = cookie(ctx.request, 'nhip_an_session');
  if (!secret) reject(401, 'Phiên không hợp lệ hoặc đã hết hạn.');
  const row = await q(ctx.db, `UPDATE sessions SET last_seen_at=?, expires_at=MIN(? ,created_at+43200000)
    WHERE token_hash=? AND expires_at>? AND last_seen_at>? AND created_at>?
    AND EXISTS (SELECT 1 FROM users WHERE id=sessions.user_id AND kind<>'system' AND (expires_at IS NULL OR expires_at>?)) RETURNING *`,
    [ctx.now, ctx.now+900000, await hash(secret), ctx.now, ctx.now-900000, ctx.now-43200000, ctx.now]).first();
  if (!row) reject(401, 'Phiên không hợp lệ hoặc đã hết hạn.');
  ctx.session = { id: row.id, createdAt: row.created_at, clientHash: ctx.clientHash };
  ctx.user = await q(ctx.db, 'SELECT * FROM users WHERE id=?', [row.user_id]).first();
  ctx.role = roleOf(ctx.env,ctx.user.username);
}
// Count every v2 request carrying a live session, including public/unknown routes
// and invalid bodies. The shared limiter increments atomically in one SQL statement.
export async function throttleSession(ctx) {
  const secret=cookie(ctx.request,'nhip_an_session');
  if (!secret) return;
  const session=await q(ctx.db,`SELECT s.id FROM sessions s JOIN users u ON u.id=s.user_id
    WHERE s.token_hash=? AND s.expires_at>? AND s.last_seen_at>? AND s.created_at>?
    AND u.kind<>'system' AND (u.expires_at IS NULL OR u.expires_at>?)`,
    [await hash(secret),ctx.now,ctx.now-900000,ctx.now-43200000,ctx.now]).first();
  if (session) await limit(ctx.db,'session:'+session.id,ctx.now,240,60000);
}
async function register(ctx, guest) {
  const {db, body, now, env} = ctx;
  fields(body, guest ? [] : ['username','displayName','password','pin'],guest ? [] : ['inviteCode']);
  const username = guest ? null : usernameInput(body.username);
  if (roleOf(env,username)==='analyst') {
    const [actual,expected]=await Promise.all([hash(typeof body.inviteCode==='string'?body.inviteCode:''),hash(typeof env.ANALYST_INVITE==='string'?env.ANALYST_INVITE:'')]);
    const matches=constantEqual(new TextEncoder().encode(actual),new TextEncoder().encode(expected));
    if (!matches || typeof env.ANALYST_INVITE!=='string' || !env.ANALYST_INVITE || typeof body.inviteCode!=='string') reject(403,'Tên đăng nhập này cần mã mời.');
  }
  const displayName = guest ? 'Khách Mây' : typeof body.displayName === 'string' ? body.displayName.normalize('NFC').trim() : '';
  if ([...displayName].length < 2 || [...displayName].length > 40 || !/^[\p{L}\p{M} ]+$/u.test(displayName)) reject(400, 'Tên hiển thị chỉ gồm chữ và dấu cách, dài 2–40 ký tự.');
  const pin = guest ? String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, '0') : body.pin;
  pinInput(pin);
  if (!guest) passwordInput(body.password, username);
  const [passwordHash, pinHash] = await Promise.all([guest ? null : hashSecret(body.password, env), hashSecret(pin, env)]);
  const uid = id(), aid = id(), tid = id(), sid = id(), secret = token();
  const previous = await hash(cookie(ctx.request,'nhip_an_session') || '');
  try {
    await db.batch([
      ...cleanup(ctx),
      q(db, 'INSERT INTO users (id,username,display_name,kind,password_hash,pin_hash,created_at,expires_at) VALUES (?,?,?,?,?,?,?,?)', [uid, username, displayName, guest?'guest':'member', passwordHash, pinHash, now, guest?now+DAY:null]),
      q(db, 'INSERT INTO accounts (id,user_id,number,name,created_at) VALUES (?,?,?,?,?)', [aid, uid, accountNumber(), displayName, now]),
      q(db, "INSERT INTO bank_transfers (id,from_account_id,to_account_id,amount,kind,note,created_at) VALUES (?,'acc-system-source',?,20000000,'topup','Số dư khởi tạo',?)", [tid, aid, now]),
      q(db, "UPDATE bank_transfers SET status='completed',completed_at=? WHERE id=?", [now, tid]),
      await sessionStatement(ctx, uid, secret, sid), audit(db, uid, 'registered', now, {client:ctx.clientHash}),
      q(db,'DELETE FROM sessions WHERE token_hash=?',[previous]),
    ]);
  } catch (error) {
    if (String(error).includes('users.username')) reject(409, 'Tên đăng nhập đã được sử dụng.');
    throw error;
  }
  const user = await q(db, 'SELECT * FROM users WHERE id=?', [uid]).first();
  const account = await q(db, 'SELECT * FROM accounts WHERE id=?', [aid]).first();
  return signedIn(ctx, { user:userView(user), account:accountView(account), ...(guest?{demoPin:pin}:{}) }, 201, secret);
}
export async function checkPassword(ctx, username, secret, user) {
  const key = await hash('login:' + username), { db, now } = ctx;
  const throttle = await q(db, 'SELECT * FROM auth_throttle WHERE key=?', [key]).first();
  if (throttle?.locked_until > now) reject(423, 'Đăng nhập đang bị khóa tạm. Vui lòng thử lại sau.', {lockedUntil:throttle.locked_until});
  const storedWork = await q(db,"SELECT MAX(CAST(substr(password_hash,length('$pbkdf2-sha256$v=1$i=')+1) AS INTEGER)) AS work FROM users WHERE kind='member'").first('work');
  const valid = await verifyLoginSecret(secret,user?.password_hash,Math.max(iterations(ctx.env),storedWork || 0));
  if (!valid) {
    const statements = [q(db, `INSERT INTO auth_throttle (key,fails,window_start,locked_until) VALUES (?,1,?,NULL)
      ON CONFLICT(key) DO UPDATE SET
        fails=CASE WHEN locked_until IS NOT NULL AND locked_until<=? THEN 1 ELSE MIN(fails+1,5) END,
        window_start=CASE WHEN locked_until IS NOT NULL AND locked_until<=? THEN ? ELSE window_start END,
        locked_until=CASE WHEN locked_until>? THEN locked_until WHEN locked_until IS NOT NULL AND locked_until<=? THEN NULL WHEN fails>=4 THEN ? ELSE NULL END RETURNING fails`,
    [key, now, now, now, now, now, now, now+900000])];
    // Same SQL schedule for existing and absent usernames (no early return).
    statements.push(q(db,"INSERT INTO audit_events (id,user_id,kind,detail_json,created_at) SELECT ?,id,'login_failed','{}',? FROM users WHERE username=? AND kind='member'",[id(),now,username]));
    await db.batch(statements);
    reject(401, LOGIN_ERROR);
  }
  return key;
}
async function login(ctx) {
  fields(ctx.body, ['username','password']);
  const username = usernameInput(ctx.body.username), secret = ctx.body.password;
  if (typeof secret !== 'string' || secret.length > 256) reject(400, 'Mật khẩu không hợp lệ.');
  const user = await q(ctx.db, "SELECT * FROM users WHERE username=? AND kind='member'", [username]).first();
  const throttleKey = await checkPassword(ctx, username, secret, user);
  const nextToken = token(), sid = id(), {db,now} = ctx;
  const statements = [...cleanup(ctx),q(db, `INSERT INTO sessions (id,user_id,token_hash,created_at,last_seen_at,expires_at)
    SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM users WHERE id=? AND password_hash=?)
    AND NOT EXISTS(SELECT 1 FROM auth_throttle WHERE key=? AND locked_until>?)`,
    [sid,user.id,await hash(nextToken),now,now,now+900000,user.id,user.password_hash,throttleKey,now]),
    q(db, `INSERT INTO notifications (id,user_id,kind,title,body,created_at) SELECT ?,?,'security','Đăng nhập từ thiết bị mới','Tài khoản vừa đăng nhập từ thiết bị chưa từng thấy. Hãy kiểm tra các phiên đăng nhập.',?
      WHERE EXISTS(SELECT 1 FROM sessions WHERE id=?) AND NOT EXISTS(SELECT 1 FROM audit_events WHERE user_id=? AND kind IN ('registered','login') AND json_extract(detail_json,'$.client')=?)`,[id(),user.id,now,sid,user.id,ctx.clientHash]),
    q(db, `INSERT INTO audit_events (id,user_id,kind,detail_json,created_at) SELECT ?,?,'login',?,? WHERE EXISTS(SELECT 1 FROM sessions WHERE id=?)`,[id(),user.id,JSON.stringify({client:ctx.clientHash}),now,sid]),
    q(db,'DELETE FROM auth_throttle WHERE key=? AND EXISTS(SELECT 1 FROM sessions WHERE id=?)',[throttleKey,sid]),
    q(db,'DELETE FROM sessions WHERE token_hash=? AND id<>? AND EXISTS(SELECT 1 FROM sessions WHERE id=?)',[await hash(cookie(ctx.request,'nhip_an_session') || ''),sid,sid])];
  if (needsRehash(user.password_hash, ctx.env)) statements.push(q(db, 'UPDATE users SET password_hash=? WHERE id=? AND password_hash=? AND EXISTS(SELECT 1 FROM sessions WHERE id=?)', [await hashSecret(secret, ctx.env),user.id,user.password_hash,sid]));
  statements.push(q(db,'SELECT id FROM sessions WHERE id=?',[sid]));
  const results = await db.batch(statements);
  if (!results.at(-1).results.length) await changedCredentials(ctx,throttleKey);
  return signedIn(ctx, {user:userView(user)}, 200, nextToken);
}
export async function auth(ctx) {
  const path = ctx.url.pathname;
  if (['/v2/auth/register','/v2/auth/guest','/v2/auth/login'].includes(path)) {
    await limit(ctx.db, 'ip:' + (ctx.request.headers.get('CF-Connecting-IP') || 'local'), ctx.now, 30, 360000);
    return path.endsWith('/login') ? login(ctx) : register(ctx, path.endsWith('/guest'));
  }
  const {db, user, body, now} = ctx;
  if (path === '/v2/me') {
    const rows = await q(db, "SELECT * FROM accounts WHERE user_id=? AND kind='payment' ORDER BY created_at,id", [user.id]).all();
    const unread = await q(db, 'SELECT COUNT(*) AS n FROM notifications WHERE user_id=? AND read_at IS NULL', [user.id]).first('n');
    return json({role:ctx.role,user:userView(user), accounts:rows.results.map(accountView), unread});
  }
  if (path.startsWith('/v2/auth/logout')) {
    fields(body, []);
    await q(db, path.endsWith('logout-all') ? 'DELETE FROM sessions WHERE user_id=?' : 'DELETE FROM sessions WHERE id=?', [path.endsWith('logout-all')?user.id:ctx.session.id]).run();
    return json({ok:true},200,{'Set-Cookie':setCookie(ctx.request,'nhip_an_session','',0)});
  }
  const isPin = path.endsWith('/pin');
  fields(body, isPin ? ['password','nextPin'] : ['current','next']);
  if (user.kind !== 'member') reject(409, 'Khách không thể đổi mật khẩu hoặc PIN.');
  const current = isPin ? body.password : body.current;
  if (typeof current !== 'string' || current.length > 256) reject(400, 'Mật khẩu không hợp lệ.');
  if (isPin) pinInput(body.nextPin); else passwordInput(body.next, user.username);
  const throttleKey = await checkPassword(ctx, user.username, current, user);
  const nextHash = await hashSecret(isPin ? body.nextPin : body.next, ctx.env);
  const eventId = id();
  const statements = [q(db, `UPDATE users SET ${isPin?'pin_hash=?,pin_fails=0,pin_locked_until=NULL':'password_hash=?'} WHERE id=? AND password_hash=?
    AND EXISTS(SELECT 1 FROM sessions WHERE id=? AND expires_at>?)
    AND NOT EXISTS(SELECT 1 FROM auth_throttle WHERE key=? AND locked_until>?)`, [nextHash,user.id,user.password_hash,ctx.session.id,now,throttleKey,now]),
    q(db,"INSERT INTO audit_events (id,user_id,kind,detail_json,created_at) SELECT ?,?,?,'{}',? WHERE changes()=1",[eventId,user.id,isPin?'pin_changed':'password_changed',now]),
    q(db,'DELETE FROM auth_throttle WHERE key=? AND EXISTS(SELECT 1 FROM audit_events WHERE id=?)',[throttleKey,eventId])];
  if (!isPin) statements.push(q(db, 'DELETE FROM sessions WHERE user_id=? AND id<>? AND EXISTS(SELECT 1 FROM audit_events WHERE id=?)', [user.id,ctx.session.id,eventId]));
  statements.push(q(db,'SELECT id FROM audit_events WHERE id=?',[eventId]));
  const results = await db.batch(statements);
  if (!results.at(-1).results.length) await changedCredentials(ctx,throttleKey);
  return json({ok:true});
}
async function changedCredentials(ctx, key) {
  const row = await q(ctx.db,'SELECT locked_until FROM auth_throttle WHERE key=?',[key]).first();
  if (row?.locked_until>ctx.now) reject(423,'Đăng nhập đang bị khóa tạm. Vui lòng thử lại sau.',{lockedUntil:row.locked_until});
  reject(409,'Thông tin xác thực vừa thay đổi; vui lòng đăng nhập lại.');
}
