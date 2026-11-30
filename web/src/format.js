export const money = value => Number.isSafeInteger(value)
  ? new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(value)
  : 'Chưa có số dư';
export const dateTime = value => new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh'
}).format(new Date(value));

export const notificationBody = text => text.replace(/(?<![\d.,])\d{4,}(?=\s+đồng)/gu, digits => BigInt(digits).toLocaleString('vi-VN'));
