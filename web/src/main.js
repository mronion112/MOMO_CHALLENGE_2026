import {bills,loan,lock,report,limits} from './screens/services.js';
import {icon} from './icons.js';
import {scan, receive, otp} from './screens/payments.js';
import { startRouter, navigation } from './router.js';
import { el, loading, empty, button } from './components.js';
import { welcome } from './screens/welcome.js';
import { login } from './screens/login.js';
import { register } from './screens/register.js';
import { home } from './screens/home.js';
import { comingSoon } from './screens/coming-soon.js';
import * as api from './api.js';
import * as telemetry from './telemetry.js';
import { transfer } from './screens/transfer.js';
import { history } from './screens/history.js';
import { beneficiaries } from './screens/beneficiaries.js';
import { topup } from './screens/topup.js';
import { notifications } from './screens/notifications.js';
import { settings } from './screens/settings.js';
const main = document.getElementById('main');
const nav = document.getElementById('navigation');
const screens = { bills, loan, lock, report, limits, scan, receive, otp, welcome, login, register, home, transfer, history, beneficiaries, topup, notifications, settings };
const titles = Object.fromEntries([...navigation.map(([route, label]) => [route, label]), ['topup', 'Nạp thử'], ['beneficiaries', 'Danh bạ']]);
const navLinks = navigation.map(([route, label, symbol]) => {
  const anchor = el('a'); anchor.href = `#/${route}`; anchor.setAttribute('aria-label',label);
  const glyph = icon(route);
  anchor.append(glyph, el('span', '', label)); nav.append(anchor); return [route, anchor];
});
let cleanup=null;
let generation = 0, started = false, hadSession = false, sessionExpired = false;
sessionStorage.removeItem('nhip-an-bank-mock');
window.addEventListener('bank-logged-out', () => { hadSession=false; sessionExpired=false; telemetry.reset(); });
window.addEventListener('bank-session-expired', () => {
  if (!hadSession) return;
  hadSession = false; sessionExpired = true; ++generation;
  cleanup?.();cleanup=null;
  telemetry.reset(); nav.hidden = true;
  main.replaceChildren(); location.replace('#/welcome');
});
async function render(route) {
  const current = ++generation;
  cleanup?.(); cleanup=null;
  telemetry.setPhase(null);
  telemetry.setAuxiliary(false);
  telemetry.setBusy(false);
  let session = null;
  try { session = await api.me(); } catch (error) {
    if (error.status !== 401) { main.replaceChildren(empty('Chưa kiểm tra được phiên', error.message)); return; }
  }
  if (current !== generation) return;
  if(session?.role==='analyst'){location.replace('/console.html');return;}
  nav.hidden = !session;
  hadSession = !!session;
  if(session) updateUnread(session.unread);
  if(session) sessionExpired=false;
  if (!started) { started = true; if(session && route !== 'home') { location.replace('#/home'); return; } }
  if(session && ['welcome','login','register'].includes(route) && !(route==='register' && session.user.kind==='guest')) { location.replace('#/home'); return; }
  if (!session && !['welcome','login','register'].includes(route)) {
    location.replace('#/welcome'); return;
  }
  for (const [name, anchor] of navLinks) {
    if (name === route) anchor.setAttribute('aria-current', 'page'); else anchor.removeAttribute('aria-current');
  }
  main.replaceChildren(loading()); main.setAttribute('aria-busy', 'true');
  try {
    const screen = await (screens[route] ? screens[route]() : comingSoon(titles[route]));
    if (generation !== current) { screen.dispose?.(); return; }
    cleanup=screen.dispose;
    if(route === 'welcome' && sessionExpired) screen.prepend(el('p','notice','Phiên đã hết hạn'));
    main.replaceChildren(screen); main.scrollTop=0;
    document.title = `${screen.querySelector('h1')?.textContent || 'TechIn Bank'} · TechIn Bank sandbox`;
  } catch (error) {
    if (generation !== current) return;
    const failure = empty(error.status === 404 ? 'Chưa khả dụng' : 'Chưa tải được', error.status === 404 ? 'Máy chủ chưa triển khai tính năng này.' : api.errorMessage(error));
    failure.append(button('Thử lại', () => render(route))); main.replaceChildren(failure);
  } finally {
    if (generation === current) { main.removeAttribute('aria-busy'); const heading=main.querySelector('h1,h2')||main;heading.tabIndex=-1;heading.focus({preventScroll:true}); window.scrollTo(0, 0); }
  }
}
startRouter(render);
function updateUnread(unread) {
 const anchor=navLinks.find(([name])=>name==='notifications')[1];
 const label=unread?`Thông báo (${unread} chưa đọc)`:'Thông báo';
 anchor.setAttribute('aria-label',label);if(unread)anchor.dataset.unread=unread>9?'9+':String(unread);else delete anchor.dataset.unread;
}
async function refreshUnread(){if(!hadSession)return;try{updateUnread((await api.me()).unread);}catch{/* Route guard handles expired sessions. */}}
window.addEventListener('bank-operation',refreshUnread);
setInterval(refreshUnread,15000);
