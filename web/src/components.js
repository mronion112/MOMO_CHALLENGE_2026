export function el(tag, className = '', text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
export function link(label, route, variant = 'secondary') {
  const node = el('a', `button button-${variant}`, label);
  node.href = `#/${route}`;
  return node;
}
export function button(label, action, variant = 'primary') {
  const node = el('button', `button button-${variant}`, label);
  node.type = 'button';
  if (action) node.addEventListener('click', action);
  return node;
}
export function field({ name, label, type = 'text', hint = '', autocomplete = 'off', pin = false }) {
  const node = el('div', 'field');
  const title = el('label', '', label); title.htmlFor = name;
  const input = el('input', pin ? 'pin-input' : '');
  Object.assign(input, { id: name, name, type, autocomplete, required: true });
  if (pin) { input.inputMode = 'numeric'; input.maxLength = 6; input.pattern = '[0-9]{6}'; }
  const help = el('p', 'hint', hint); help.id = `${name}-hint`;
  const error = el('p', 'field-error'); error.id = `${name}-error`; error.setAttribute('aria-live', 'polite');
  input.setAttribute('aria-describedby', `${help.id} ${error.id}`);
  const setError = message => { error.textContent = message; input.setAttribute('aria-invalid', String(!!message)); };
  input.addEventListener('input', () => setError(''));
  node.append(title, input, help, error);
  return { node, input, setError };
}
export function steps(labels, current) {
  const list = el('ol', 'steps'); list.setAttribute('aria-label', 'Tiến trình');
  labels.forEach((label, index) => {
    const item = el('li', '', `${index + 1}. ${label}`);
    if (index === current) item.setAttribute('aria-current', 'step');
    list.append(item);
  });
  return list;
}
export function loading() {
  const node = el('p', 'loading', 'Đang tải dữ liệu mẫu…'); node.setAttribute('role', 'status'); return node;
}
export function empty(title, detail) {
  const node = el('section', 'card empty-state stack'); node.append(el('h2', '', title), el('p', 'muted', detail)); return node;
}
let toastTimer;
export function toast(message) {
  clearTimeout(toastTimer);
  document.getElementById('toast').textContent = message;
  toastTimer = setTimeout(() => { document.getElementById('toast').textContent = ''; }, 4500);
}
export const sampleNote = () => el('p', 'notice', 'Dữ liệu mẫu · danh tính, phiên, số dư và giao dịch đều mô phỏng trên trình duyệt. Không chuyển tiền thật.');
