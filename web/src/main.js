import { startRouter, navigation } from './router.js';
import { el, loading, empty, button } from './components.js';
import { welcome } from './screens/welcome.js';
import { login } from './screens/login.js';
import { register } from './screens/register.js';
import { home } from './screens/home.js';
import { comingSoon } from './screens/coming-soon.js';
const main = document.getElementById('main');
const nav = document.getElementById('navigation');
const screens = { welcome, login, register, home };
const titles = Object.fromEntries([...navigation.map(([route, label]) => [route, label]), ['topup', 'Nạp thử'], ['beneficiaries', 'Danh bạ']]);
const navLinks = navigation.map(([route, label, symbol]) => {
  const anchor = el('a'); anchor.href = `#/${route}`;
  const icon = el('span', 'nav-symbol', symbol); icon.setAttribute('aria-hidden', 'true');
  anchor.append(icon, el('span', '', label)); nav.append(anchor); return [route, anchor];
});
let generation = 0;
async function render(route) {
  const current = ++generation;
  for (const [name, anchor] of navLinks) {
    if (name === route) anchor.setAttribute('aria-current', 'page'); else anchor.removeAttribute('aria-current');
  }
  main.replaceChildren(loading()); main.setAttribute('aria-busy', 'true');
  try {
    const screen = await (screens[route] ? screens[route]() : comingSoon(titles[route]));
    if (generation !== current) return;
    main.replaceChildren(screen);
    document.title = `${screen.querySelector('h1')?.textContent || 'Nhịp An'} · Nhịp An Sandbox`;
  } catch {
    if (generation !== current) return;
    const failure = empty('Chưa tải được', 'Vui lòng thử lại để xem dữ liệu mẫu.');
    failure.append(button('Thử lại', () => render(route))); main.replaceChildren(failure);
  } finally {
    if (generation === current) { main.removeAttribute('aria-busy'); main.focus({ preventScroll: true }); window.scrollTo(0, 0); }
  }
}
startRouter(render);
