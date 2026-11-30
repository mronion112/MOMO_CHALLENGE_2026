import * as api from '../api.js';
import {page,input,action,el,button} from './shared.js';
export async function beneficiaries(){
 const root=page('Danh bạ'),form=el('section','card stack');root.append(form);
 const number=input(form,'contact-number','Số tài khoản'),nickname=input(form,'nickname','Tên gợi nhớ');let found=null;
 const preview=el('p','notice');form.append(preview);number.input.addEventListener('input',()=>{found=null;preview.textContent='';});
 action(form,'Tra tên',async()=>{found=await api.lookup(number.input.value.trim());preview.textContent=`${found.displayName}${found.warning?' · '+found.warning:''}`;},'secondary');
 action(form,'Thêm danh bạ',async()=>{if(!found||found.number!==number.input.value.trim())throw Error('Hãy tra tên người nhận trước.');await api.beneficiaries.add({toNumber:found.number,nickname:nickname.input.value});number.input.value='';nickname.input.value='';found=null;preview.textContent='Đã thêm liên hệ.';await render();});
 const list=el('div','stack');root.append(list);
 async function render(){list.replaceChildren();for(const c of await api.beneficiaries.list()){const card=el('section','card stack');card.append(el('h2','',c.nickname),el('p','',`${c.displayName} · ${c.number}`));const name=input(card,`nickname-${c.id}`,'Tên gợi nhớ mới','text',c.nickname);action(card,'Lưu tên',async()=>{await api.beneficiaries.rename(c.id,name.input.value);await render();},'secondary');action(card,'Xóa liên hệ',()=>{const confirm=el('div','notice stack');confirm.append(el('p','',`Xóa ${c.nickname} khỏi danh bạ?`));action(confirm,'Đồng ý xóa',async()=>{await api.beneficiaries.remove(c.id);await render();});confirm.append(button('Giữ lại',()=>confirm.remove(),'secondary'));card.append(confirm);},'secondary');list.append(card);}if(!list.children.length)list.append(el('p','','Danh bạ chưa có người nhận. Nhập số tài khoản, tra tên rồi chọn Thêm danh bạ.'));}
 await render();return root;
}
