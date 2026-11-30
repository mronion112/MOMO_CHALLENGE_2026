import { el, empty, link } from '../components.js';
export function comingSoon(title = 'Trang chưa có') {
  const root = el('section', 'stack'); root.append(el('h1', '', title), empty('Sắp có', 'Tính năng đang được chuẩn bị. Bạn có thể tiếp tục khám phá trang chủ mẫu.'), link('Về trang chủ', 'home')); return root;
}
