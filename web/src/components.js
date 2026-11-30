import { icon } from './icons.js';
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
    const item = el('li'); item.setAttribute('aria-label', `${index + 1}. ${label}`); item.append(el('span','step-number',String(index+1)),el('span','step-label',label));
    if (index === current) item.setAttribute('aria-current', 'step');
    list.append(item);
  });
  return list;
}
export function loading() {
  const node=el('div','loading stack');node.setAttribute('role','status');node.append(el('p','','Đang tải dữ liệu mẫu…'));for(let i=0;i<3;i++)node.append(el('div','skeleton'));return node;
}
export function empty(title, detail) {
  const node = el('section', 'card empty-state stack'); node.append(el('h2', '', title), el('p', 'muted', detail)); return node;
}
let toastTimer;
export function toast(message) {
  clearTimeout(toastTimer);
  document.getElementById('toast').textContent = message; document.body.classList.add('has-toast');
  toastTimer = setTimeout(() => { document.getElementById('toast').textContent = ''; document.body.classList.remove('has-toast'); }, 4500);
}
export const sampleNote = () => el('p', 'notice', 'Dữ liệu mẫu · danh tính, phiên, số dư và giao dịch đều mô phỏng trên trình duyệt. Không chuyển tiền thật.');

export function backButton(action) {
 const node=button('',action,'text');node.classList.add('icon-button');node.setAttribute('aria-label','Quay lại');node.append(icon('back'));return node;
}
export function recipient(payee,action,isNew=false) {
 const row=button('',action,'secondary');row.classList.add('recipient');
 const avatar=el('span','avatar',payee.displayName.split(/\s+/).slice(-2).map(x=>x[0]).join(''));
 const text=el('span','recipient-text');text.append(el('strong','',payee.displayName),el('span','hint numeric',payee.number));
 if(payee.warning||isNew)text.append(el('span',payee.warning?'badge risk-verify':'badge',payee.warning?'Cảnh báo':'Người nhận mới'));
 row.append(avatar,text);return row;
}
export function pinBoxes(root,value,onChange) {
 const group=el('fieldset','pin-group');group.append(el('legend','','PIN 6 số'));const boxes=el('div','pin-boxes');const inputs=[];
 const update=()=>onChange(inputs.map(n=>n.value).join(''));
 for(let i=0;i<6;i++){
  const n=el('input');Object.assign(n,{type:'password',inputMode:'numeric',maxLength:1,autocomplete:'off',value:value[i]||''});n.setAttribute('aria-label',`Chữ số PIN ${i+1}`);
  n.addEventListener('input',()=>{n.value=n.value.replace(/\D/g,'').slice(-1);update();if(n.value)inputs[i+1]?.focus();});
  n.addEventListener('keydown',e=>{if(e.key==='Backspace'&&!n.value)inputs[i-1]?.focus();if(e.key==='ArrowLeft')inputs[i-1]?.focus();if(e.key==='ArrowRight')inputs[i+1]?.focus();});
  n.addEventListener('paste',e=>{e.preventDefault();const digits=e.clipboardData.getData('text').replace(/\D/g,'').slice(0,6-i);[...digits].forEach((d,k)=>inputs[i+k].value=d);update();inputs[Math.min(5,i+digits.length)]?.focus();});
  inputs.push(n);boxes.append(n);
 }
 group.append(boxes);root.append(group);return {setError:message=>{let error=group.querySelector('[role=alert]');if(!error){error=el('p','field-error');error.setAttribute('role','alert');group.append(error);}error.textContent=message;inputs[0].focus();}};
}
