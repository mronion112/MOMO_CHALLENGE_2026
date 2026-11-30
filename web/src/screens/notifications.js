import * as api from '../api.js';
import {page,action,el} from './shared.js';
import {dateTime,notificationBody} from '../format.js';
export async function notifications(){
 const root=page('Thông báo'),list=el('div','stack');let cursor=null;
 action(root,'Đánh dấu tất cả đã đọc',async()=>{await api.notifications.markRead({all:true});await render();});root.append(list);
 const more=action(root,'Xem thông báo cũ hơn',()=>render(true),'secondary');
 async function render(append=false){
  const page=await api.notifications.page(append?{after:cursor}:{});if(!append)list.replaceChildren();
  cursor=page.nextCursor;more.hidden=!cursor;
  for(const n of page.notifications){const card=el('section','card stack');card.append(el('h2','',n.title),el('p','',notificationBody(n.body)),el('p','hint',`${n.readAt?'Đã đọc':'Chưa đọc'} · ${dateTime(n.createdAt)}`));if(!n.readAt)action(card,'Đánh dấu đã đọc',async()=>{await api.notifications.markRead({ids:[n.id]});await render();},'secondary');list.append(card);}
  if(!list.children.length)list.append(el('p','','Chưa có thông báo. Thử nạp hoặc chuyển tiền để nhận cập nhật tại đây.'));
 }
 await render();return root;
}
