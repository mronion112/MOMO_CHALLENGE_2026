// MẪU C0–C2: không fetch, không cookie/token, không lưu dữ liệu nhập.
// Chữ ký tạm theo NGAN-HANG-SO.md §5, chờ contracts/v2.md của lane A.
export const MOCK = true;
const user = { id: 'sample-user', username: 'minh_an', displayName: 'Minh An', kind: 'guest' };
const account = { id: 'sample-account', number: '0000000101', name: 'Minh An', kind: 'payment', balance: 20000000, status: 'active' };
const rows = [
  ['sample-5', 'Nhận từ Vườn Mây', 'credit', 300000, '2026-12-01T09:20:00+07:00'],
  ['sample-4', 'Gửi Lam Chi', 'debit', 150000, '2026-11-30T18:10:00+07:00'],
  ['sample-3', 'Học phí Lớp Mầm', 'debit', 650000, '2026-11-29T10:30:00+07:00'],
  ['sample-2', 'Nạp tiền thử', 'credit', 500000, '2026-11-28T08:15:00+07:00'],
  ['sample-1', 'Số dư khởi tạo', 'credit', 20000000, '2026-11-27T08:00:00+07:00']
].map(([id, note, direction, amount, createdAt]) => ({ id, accountId: account.id, note, direction, amount, createdAt }));
const sample = async value => {
  await new Promise(resolve => setTimeout(resolve, 180));
  return structuredClone(value);
};
export async function me() { return sample({ user, accounts: [account], unread: 0 }); }
// Adapter của GET /v2/me; kế hoạch chưa định nghĩa GET /v2/accounts.
export async function accounts() { return sample({ accounts: [account] }); }
export async function entries(accountId, query = {}) {
  let result = accountId === account.id ? rows : [];
  if (query.direction) result = result.filter(row => row.direction === query.direction);
  if (query.q) result = result.filter(row => row.note.toLocaleLowerCase('vi').includes(query.q.toLocaleLowerCase('vi')));
  if (query.from) result = result.filter(row => new Date(row.createdAt).getTime() >= Number(query.from));
  if (query.to) result = result.filter(row => new Date(row.createdAt).getTime() <= Number(query.to));
  if (query.min != null) result = result.filter(row => row.amount >= Number(query.min));
  if (query.max != null) result = result.filter(row => row.amount <= Number(query.max));
  return sample({ entries: query.cursor ? [] : result, nextCursor: null });
}
export async function login({ username, password }) {
  // Chỉ minh họa gửi biểu mẫu; KHÔNG xác thực tài khoản thật.
  void username; void password;
  return sample({ user });
}
export async function register({ username, displayName, password, pin }) {
  void username; void displayName; void password; void pin;
  return sample({ user, account });
}
export async function guest() { return sample({ user, account, demoPin: '123456' }); }
