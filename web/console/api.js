// Cookie session; uncertain writes keep the same key and body for an explicit retry.
export function createApi(fetcher = (...args) => fetch(...args), onExpired = () => {}) {
  const pending = new Map();
  let epoch = 0;
  const clear = () => { epoch++; pending.clear(); };
  async function request(path, method = 'GET', body) {
    const writing = method !== 'GET', version = epoch;
    const serialized = writing ? JSON.stringify(body ?? {}) : undefined;
    const identity = `${method}:${path}:${serialized}`;
    const operation = pending.get(identity) || { key: crypto.randomUUID(), body: serialized };
    if (writing) pending.set(identity, operation);
    let response, data;
    try {
      response = await fetcher(`/v2${path}`, {
        method, credentials: 'same-origin', cache: 'no-store',
        headers: { Accept: 'application/json', ...(writing ? {
          'Content-Type': 'application/json', 'Idempotency-Key': operation.key
        } : {}) }, ...(writing ? { body: operation.body } : {})
      });
      const text = await response.text();
      data = text ? JSON.parse(text) : {};
    } catch (cause) {
      throw Object.assign(new Error('Mất kết nối. Chưa xác định kết quả; hãy thử lại cùng thao tác.'), { status: 0, cause });
    }
    if (version !== epoch) throw Object.assign(new Error('Phiên đã thay đổi. Hãy tải lại.'), { status: 0 });
    if (response.status < 500) pending.delete(identity);
    if (!response.ok) {
      if (response.status === 401 && !path.startsWith('/auth/')) { clear(); onExpired(); }
      throw Object.assign(new Error(data.error || `Không thực hiện được yêu cầu (${response.status}).`), data, { status: response.status });
    }
    return data;
  }
  const post = (path, body = {}) => request(path, 'POST', body);
  const id = encodeURIComponent;
  const query = values => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(values)) if (value != null && value !== '') params.set(key, value);
    return params.size ? `?${params}` : '';
  };
  return {
    clear,
    login: ({ username, password }) => post('/auth/login', { username, password }),
    register: ({ username, displayName, password, pin, inviteCode }) => post('/auth/register', { username, displayName, password, pin, inviteCode }),
    logout: async () => { const result = await post('/auth/logout'); clear(); return result; },
    me: () => request('/me'),
    summary: () => request('/console/summary'),
    events: after => request('/console/events' + query({ after })),
    cases: ({ action, status, q, cursor } = {}) => request('/cases' + query({ scope: 'all', action, status, q, cursor })),
    case: value => request(`/cases/${id(value)}?scope=all`),
    compare: value => post(`/cases/${id(value)}/compare?scope=all`),
    review: (value, { review, note }) => post(`/cases/${id(value)}/review?scope=all`, { review, note }),
    freeze: (value, reason) => post(`/console/accounts/${id(value)}/freeze`, { reason }),
    unfreeze: value => post(`/console/accounts/${id(value)}/unfreeze`),
    unrestrict: value => post(`/console/accounts/${id(value)}/unrestrict`),
    watchlist: () => request('/console/watchlist'),
    addWatch: (accountNumber, reason) => post('/console/watchlist', { accountNumber, reason }),
    removeWatch: value => request(`/console/watchlist/${id(value)}`, 'DELETE', {})
  };
}

export function errorText(error) {
  return (error.status === 429 ? 'Thao tác quá nhanh. Hãy chờ rồi thử lại.' : error.message)
    + (error.remainingAttempts != null ? ` Còn ${error.remainingAttempts} lần thử.` : '')
    + (error.lockedUntil ? ` Mở lại lúc ${new Date(error.lockedUntil).toLocaleString('vi-VN')}.` : '');
}
