import {el,button,field,link,backButton,formError} from '../components.js';
import {errorMessage} from '../api.js';
import {meaningful} from '../telemetry.js';
export function page(title){const root=el('section','stack');if(title!=='Chuyển tiền'&&title!=='Bàn chuyên viên')root.append(backButton(()=>{location.hash='/home';}));root.append(el('h1','',title));return root;}
export function message(root){const n=el('p','field-error');n.setAttribute('role','alert');root.append(n);return n;}
export function action(root,label,fn,variant='primary'){const b=button(label,async event=>{if(b.disabled)return;if(event.isTrusted)meaningful();b.disabled=true;try{await fn();}catch(e){let n=root.querySelector('[role=alert]');if(!n)n=message(root);formError(root,n,errorMessage(e));}finally{b.disabled=false;}},variant);root.append(b);return b;}
export function input(root,name,label,type='text',value=''){const f=field({name,label,type});f.input.value=value;root.append(f.node);return f;}
export function detail(root,row,money,dateTime){const box=el('section','card stack');box.append(el('h2','','Chi tiết giao dịch'),el('p','',`Mã: ${row.transferId}`),el('p','',`${row.counterparty.displayName} · ${row.counterparty.number}`),el('p','',row.note),el('p','',dateTime(row.createdAt)),el('p','',money(row.amount)),el('p','',`Số dư sau: ${money(row.balanceAfter)}`),button('Đóng chi tiết',()=>box.remove(),'secondary'));root.append(box);box.scrollIntoView({block:'nearest'});}
export {el,button,field,link};
