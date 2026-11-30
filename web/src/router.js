export const navigation = [
  ['home', 'Trang chủ', '⌂'], ['transfer', 'Chuyển tiền', '↗'], ['history', 'Lịch sử', '≡'],
  ['notifications', 'Thông báo', '◌'], ['settings', 'Cài đặt', '⚙']
];
export function navigate(route) { location.hash = `/${route}`; }
export function startRouter(render) {
  const update = () => {
    if (location.hash === '#main') { document.getElementById('main').focus(); return; }
    render(location.hash.replace(/^#\/?/, '').split('?')[0] || 'welcome');
  };
  window.addEventListener('hashchange', update);
  update();
  return () => window.removeEventListener('hashchange', update);
}
