import * as api from '../api.js';
import {page,input,action,el,detail} from './shared.js';
import {money,dateTime} from '../format.js';
export async function history(){
 const root=page('Lịch sử và sao kê'),account=(await api.me()).accounts[0];
 const unfinished=el('details','card stack');unfinished.append(el('summary','','Lệnh chưa hoàn tất'));root.append(unfinished);
 async function loadUnfinished(){
  try{const {cases}=await api.cases.list();const rows=cases.filter(c=>['held','cancelled','verify'].includes(c.status)).sort((a,b)=>b.createdAt-a.createdAt);
   unfinished.replaceChildren(el('summary','','Lệnh chưa hoàn tất'));
   for(const c of rows){const row=el('div','stack');row.append(el('strong','',({held:'Đã dừng',cancelled:'Đã hủy',verify:'Đang hỏi thêm'})[c.status]),el('p','',c.to.displayName),el('p','numeric',money(c.amount)),el('p','hint',dateTime(c.createdAt)));unfinished.append(row);}
   if(!rows.length)unfinished.append(el('p','','Không có lệnh chưa hoàn tất.'));
  }catch(error){unfinished.append(el('p','',api.errorMessage(error)));action(unfinished,'Thử lại',loadUnfinished,'secondary');}
 }
 await loadUnfinished();
 const filters=el('div','stack');root.append(filters);
 const q=input(filters,'search','Tìm theo tên hoặc lời nhắn'),from=input(filters,'from','Từ ngày','date'),to=input(filters,'to','Đến ngày','date');
 const label=el('label','','Chiều tiền');label.htmlFor='direction';const direction=el('select');direction.id='direction';for(const [value,text]of [['','Tất cả'],['credit','Tiền vào'],['debit','Tiền ra']]){const o=el('option','',text);o.value=value;direction.append(o);}filters.append(label,direction);
 const list=el('div','stack');let cursor=null,generation=0,query={};
 const more=action(root,'Tải thêm',()=>load(false),'secondary');
 async function load(reset){const version=++generation;if(reset){query={q:q.input.value,direction:direction.value,from:from.input.value?new Date(`${from.input.value}T00:00:00+07:00`).getTime():undefined,to:to.input.value?new Date(`${to.input.value}T23:59:59.999+07:00`).getTime():undefined};if(query.from>query.to){from.setError('Ngày bắt đầu phải trước ngày kết thúc.');return;}cursor=null;list.replaceChildren();}
 const data=await api.entries(account.id,{...query,cursor});if(version!==generation)return;
 for(const row of data.entries){const day=new Intl.DateTimeFormat('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'}).format(new Date(row.createdAt));let group=[...list.children].find(n=>n.dataset.day===day);if(!group){group=el('section','stack');group.dataset.day=day;group.append(el('h2','',day));list.append(group);}action(group,`${row.direction==='credit'?'+':'−'}${money(row.amount)} · ${row.counterparty.displayName} · ${row.note}`,()=>detail(root,row,money,dateTime),'secondary');}
 if(!list.children.length)list.append(el('p','','Không có giao dịch phù hợp. Xóa từ khóa hoặc mở rộng khoảng ngày rồi áp dụng lại bộ lọc.'));cursor=data.nextCursor;more.hidden=!cursor;
 }
 action(filters,'Áp dụng bộ lọc',()=>load(true));root.insertBefore(list,more);await load(true);return root;
}
