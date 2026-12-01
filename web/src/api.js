// Cookie authentication; unresolved writes retain their key and exact body in memory.
const pending = new Map();
export let demoPin = null;
export function clearSession() {
  pending.clear(); demoPin = null;
  globalThis.sessionStorage?.removeItem('nhip-an-bank-mock');
  globalThis.sessionStorage?.removeItem('bank-last-transfer');
}
export function errorMessage(error) {
  if (error.status === 404) return error.message || 'Máy chủ chưa triển khai tính năng này.';
  if (error.status === 429) return 'Thao tác quá nhanh';
  const until = error.lockedUntil ?? error.restrictedUntil;
  return (error.message || 'Mất kết nối. Hãy thử lại cùng thao tác.')
    + (error.remainingAttempts != null ? ` Còn ${error.remainingAttempts} lần thử.` : '')
    + (until ? ` Mở lại lúc ${new Date(until).toLocaleString('vi-VN')}.` : '');
}
function expired() {
  clearSession();
  globalThis.dispatchEvent?.(new Event('bank-session-expired'));
}
async function request(path, method = 'GET', body) {
  const writing = method !== 'GET', keyed = writing && !path.startsWith('/auth/');
  const identity = method + ':' + path + ':' + JSON.stringify(body);
  const operation = pending.get(identity) || {key: crypto.randomUUID(), body: JSON.stringify(body)};
  if (keyed) pending.set(identity, operation);
  let response, data;
  try {
    response = await fetch('/v2' + path, {method, credentials: 'same-origin', cache: 'no-store',
      headers: {Accept: 'application/json', 'Content-Type': 'application/json', ...(keyed ? {'Idempotency-Key': operation.key} : {})},
      ...(writing ? {body: operation.body} : {})});
    data = await response.json();
  } catch (cause) { throw Object.assign(new Error('Mất kết nối. Chưa xác định kết quả; thử lại cùng thao tác.'), {status: 0, cause}); }
  if (response.status < 500) pending.delete(identity);
  if (!response.ok) {
    const error = Object.assign(new Error(data.error), data, {status: response.status});
    // Confirm also uses 401 for PIN/OTP. Probe the session before deciding to sign out.
    if (response.status === 401 && !path.startsWith('/auth/')) {
      if (path === '/me') expired();
      else { try { await me(); } catch (probe) { if (probe.status !== 401) throw error; } }
    }
    throw error;
  }
  if (writing) globalThis.dispatchEvent?.(new Event('bank-operation'));
  return data;
}
const post = (path, body = {}) => request(path, 'POST', body);
const idPath = id => encodeURIComponent(id);
const query = values => { const params = new URLSearchParams(); for (const [k,v] of Object.entries(values)) if(v != null && v !== '') params.set(k,v); return params.size ? '?' + params : ''; };
export async function guest() { clearSession(); const data = await post('/auth/guest'); demoPin = data.demoPin; return data; }
export async function register({username,displayName,password,pin}) { clearSession(); return post('/auth/register',{username,displayName,password,pin}); }
export async function login({username,password}) { clearSession(); return post('/auth/login',{username,password}); }
export async function logout() { const data = await post('/auth/logout'); clearSession(); globalThis.dispatchEvent?.(new Event('bank-logged-out')); return data; }
export async function logoutAll() { const data = await post('/auth/logout-all'); clearSession(); globalThis.dispatchEvent?.(new Event('bank-logged-out')); return data; }
export const me = () => request('/me');
export const lookup = number => request('/accounts/lookup' + query({number}));
export function entries(accountId,{cursor,from,to,direction,min,max,q}={}) { return request(`/accounts/${idPath(accountId)}/entries` + query({cursor,from,to,direction,min,max,q})); }
export const topup = ({accountId,amount}) => post('/topups',{accountId,amount});
export const createTransfer = ({fromAccountId,toNumber,amount,note}) => post('/transfers',{fromAccountId,toNumber,amount,note});
export const requestOtp = id => post(`/transfers/${idPath(id)}/otp`);
export const confirmTransfer = (id,{pin,otp,features}) => post(`/transfers/${idPath(id)}/confirm`,{pin,otp,features});
export const respondTransfer = (id,{choice,answer}) => post(`/transfers/${idPath(id)}/respond`,{choice,answer});
export const getTransfer = id => request(`/transfers/${idPath(id)}`);
export const beneficiaries = {
 async list() { return (await request('/beneficiaries')).beneficiaries; },
 add: ({toNumber,nickname}) => post('/beneficiaries',{toNumber,nickname}),
 async rename(id,nickname) { const row = (await this.list()).find(row => row.id === id); if(!row) throw Object.assign(new Error('Không tìm thấy liên hệ.'),{status:404}); return request(`/beneficiaries/${idPath(id)}`,'PATCH',{toNumber:row.number,nickname}); },
 remove: id => request(`/beneficiaries/${idPath(id)}`,'DELETE',{})
};
export const notifications = {
 page: ({after}={}) => request('/notifications'+query({after})),
 async list(options={}) { return (await this.page(options)).notifications; },
 markRead: ({ids,all}) => post('/notifications/read',{ids,all})
};
export const sandbox = {
 async directory() { return (await request('/sandbox/directory')).accounts; },
 async otpInbox() { return (await request('/sandbox/otp-inbox')).messages; }
};
export const changePassword = ({current,next}) => post('/me/password',{current,next});
export const changePin = ({password,nextPin}) => post('/me/pin',{password,nextPin});
export const cases = { list: () => request('/cases') };
export const lockAccount = () => post('/me/lock');
export const unlockAccount = credentials => post('/me/unlock',credentials);
export const sessions = () => request('/me/sessions');
export const revokeSession = id => request(`/me/sessions/${idPath(id)}`,'DELETE',{});
export const limits = () => request('/me/limits');
export const billers = () => request('/bills/billers');
export const lookupBill = (biller,code) => request('/bills/lookup'+query({biller,code}));
export const loanOffer = () => request('/loans/offer');
export const loans = () => request('/loans');
export const borrow = ({amount,termMonths,pin}) => post('/loans',{amount,termMonths,pin});
export const repay = (id,{amount,pin}) => post(`/loans/${idPath(id)}/repay`,{amount,pin});
export const reportAccount = ({accountNumber,category,note}) => post('/reports',{accountNumber,category,note});
