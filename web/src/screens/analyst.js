import {cases} from '../api.js';
import {page,el,action,input,link} from './shared.js';
import {empty,loading,backButton,toast} from '../components.js';
import {money,dateTime} from '../format.js';
const labels={continue:'Hoàn tất',step_up:'Cần thêm bước',verify:'Hỏi thêm',hold:'Đã dừng',block:'Tạm khóa'};
const metrics={reviewVisibleMs:'Thời gian xem lại',editReturns:'Số lần quay lại sửa',hiddenCount:'Số lần ẩn trang',hiddenMs:'Thời gian ẩn trang'};
const reviewLabels={checked:'Đã kiểm tra',follow_up:'Cần theo dõi',false_alarm:'Báo nhầm'};
function measurement(key,value){return value==null?'Không đo':key.endsWith('Ms')?`${(value/1000).toLocaleString('vi-VN',{minimumFractionDigits:1,maximumFractionDigits:1})} giây`:`${value.toLocaleString('vi-VN')} lần`;}
function eventText(event){
 const d=event.detail||{};
 switch(event.kind){
  case 'risk_decision':return `Bộ máy rủi ro: ${labels[d.action]?.toLocaleLowerCase('vi-VN')||d.action} · ${d.score} điểm${Array.isArray(d.codes)&&d.codes.length?' · '+d.codes.join(', '):''}`;
  case 'transfer.responded':return `Người gửi chọn ${{hold:'dừng lại',verified:'tiếp tục sau khi tự xác minh',cancel:'hủy lệnh'}[d.choice]||d.choice}, trả lời: ${{yes:'Có',unsure:'Chưa chắc',no:'Không'}[d.answer]||'Chưa trả lời'}`;
  case 'pin_failed':return 'Nhập sai PIN';
  case 'transfer.completed':return 'Lệnh hoàn tất';
  case 'case.reviewed':return `Chuyên viên ghi nhãn: ${reviewLabels[d.review]||d.review}${d.note?' · '+d.note:''}`;
  default:return event.kind;
 }
}
export async function analyst(){
 const root=page('Bàn chuyên viên');root.prepend(link('Về Cài đặt','settings','text'));
 root.append(el('p','notice','Ca của phiên hiện tại · đánh giá chỉ ghi nhận xét, không chuyển tiền.'));
 const layout=el('div','analyst-layout'),queue=el('section','stack'),detail=el('section','stack case-detail');layout.append(queue,detail);root.append(layout);
 const label=el('label','','Lọc theo hành động');label.htmlFor='case-filter';const filter=el('select');filter.id='case-filter';
 for(const [value,text]of [['','Tất cả hành động'],...Object.entries(labels)]){const option=el('option','',text);option.value=value;filter.append(option);}
 queue.append(el('h2','','Hàng chờ'),label,filter);const list=el('div','stack');queue.append(list);
 let scope;
 const scopeLabel=el('label','','Phạm vi ca');scopeLabel.htmlFor='case-scope';const scopeSelect=el('select');scopeSelect.id='case-scope';for(const [value,text] of [['','Ca của tôi'],['all','Tất cả ca']]){const option=el('option','',text);option.value=value;scopeSelect.append(option);}scopeLabel.hidden=true;scopeSelect.hidden=true;queue.prepend(scopeLabel,scopeSelect);
 try{await cases.list('all');scopeLabel.hidden=false;scopeSelect.hidden=false;}catch{/* Chỉ hiện sau khi máy chủ xác nhận quyền. */}
 let {cases:rows}=await cases.list();rows.sort((a,b)=>b.risk.score-a.risk.score||b.createdAt-a.createdAt||a.id.localeCompare(b.id));let generation=0;
 scopeSelect.addEventListener('change',async()=>{scopeSelect.disabled=true;++generation;scope=scopeSelect.value||undefined;detail.replaceChildren();try{rows=(await cases.list(scope)).cases;renderQueue();}catch(error){if(error.status===403){scope=undefined;scopeSelect.value='';scopeSelect.hidden=true;scopeLabel.hidden=true;rows=(await cases.list()).cases;renderQueue();}else{detail.replaceChildren(empty('Chưa tải được phạm vi',error.message));}}finally{scopeSelect.disabled=false;}});
 function renderQueue(){list.replaceChildren();for(const c of rows.filter(c=>!filter.value||c.risk.action===filter.value)){
  const row=action(list,'',()=>open(c.id),'secondary');row.classList.add('case-row');row.append(el('span',`badge risk-${c.risk.action}`,`${c.risk.score} điểm · ${labels[c.risk.action]}`),el('strong','',`${c.from.displayName} → ${c.to.displayName}`),el('span','numeric',money(c.amount)),el('span','hint',dateTime(c.createdAt)));row.setAttribute('aria-label',`Mở ca ${c.id}, ${c.risk.score} điểm`);
 }if(!list.children.length)list.append(empty('Không có ca phù hợp','Chọn Tất cả hành động để xem lại hàng chờ.'));}
 filter.addEventListener('change',renderQueue);renderQueue();detail.append(empty('Chọn một ca','Chạm vào hàng chờ để xem lý do, dòng thời gian và ghi đánh giá.'));
 async function open(id){
  const version=++generation;detail.replaceChildren(loading());
  try{
   const c=await cases.get(id,scope);let comparison=null;try{comparison=await cases.compare(id,scope);}catch(error){if(error.status!==409)throw error;}if(version!==generation)return;
   detail.replaceChildren();const back=backButton(()=>queue.scrollIntoView({block:'start'}));detail.append(back,el('h2','',`Chi tiết ${c.id}`),el('p','',`${c.from.displayName} → ${c.to.displayName}`),el('p','balance numeric',money(c.amount)));
   const score=el('section',`card stack risk-${c.risk.action}`);score.append(el('h3','',`${c.risk.score} điểm · ${labels[c.risk.action]}`),el('p','hint','Mốc: 30 thêm bước · 60 hỏi thêm · 90 dừng · 120 tạm khóa. Điểm không giới hạn ở 100.'));
   for(const r of [...c.risk.reasons].sort((a,b)=>b.points-a.points)){
    const row=el('div','reason stack');row.append(el('strong','',`${r.code} · +${r.points}`));const bar=el('progress');bar.max=Math.max(1,c.risk.score);bar.value=r.points;bar.setAttribute('aria-label',`${r.code}: ${r.points} trên tổng ${c.risk.score} điểm`);row.append(bar,el('p','',r.text));score.append(row);
   }detail.append(score);
   const measurements=el('section','card stack');measurements.append(el('h3','','Bốn số đo thao tác'));for(const [key,title]of Object.entries(metrics)){const row=el('div','receipt-row');row.append(el('span','',title),el('strong','numeric',measurement(key,c.features?.[key])));measurements.append(row);}detail.append(measurements,el('p','notice',`Người gửi trả lời: ${{yes:'Có',unsure:'Chưa chắc',no:'Không'}[c.senderAnswer]||'Chưa trả lời'}`));
   const timeline=el('section','card stack');timeline.append(el('h3','','Dòng thời gian'));const events=el('ol','timeline');for(const e of c.timeline){const item=el('li','stack');item.append(el('strong','',eventText(e)),el('span','hint',dateTime(e.createdAt)));events.append(item);}timeline.append(events);detail.append(timeline);
   const policies=el('section','card stack');policies.append(el('h3','','So ba chính sách'),el('p','hint','Kết quả tham chiếu mẫu; điểm assessment từ 0 đến 1, tách khỏi điểm rủi ro ở trên.'));
   if(comparison){for(const [key,title]of [['baseline','Ngữ cảnh'],['combined','Kết hợp'],['phase','Theo giai đoạn']]){const a=comparison[key],box=el('div','policy');box.append(el('h3','',title),el('p','',`${a.action==='verify'?'Hỏi thêm':'Tiếp tục'} · ${a.score==null?'Không có điểm':a.score} · ${a.coverage==='sufficient'?'Đủ số đo':'Thiếu số đo'}`),el('p','',a.reasons.join(' ')),el('p','hint',`${a.modelVersion} · ${a.policyVersion}`));policies.append(box);}
   const x=comparison.explain;if(x){policies.append(el('p','',`Khoảng cách ${x.distance}; chỉ thời gian hiện ${x.foregroundDistance??'không có'}; ngưỡng ${x.threshold}. Khoảng cách lớn hơn ngưỡng biểu thị lệch bộ tham chiếu mẫu.`));for(const d of x.deviations)policies.append(el('p','',`${metrics[d.feature]}: ${measurement(d.feature,d.value)}, trung bình lân cận ${measurement(d.feature,d.nearestMean)}.`));policies.append(el('p','hint',`${x.nearest.length} điểm lân cận trong bộ tham chiếu mẫu.`));}else policies.append(el('p','','Không có giải thích khoảng cách vì thiếu số đo.'));}else policies.append(el('p','','Ca chưa có đánh giá để so sánh.'));detail.append(policies);
   const form=el('section','card stack');form.append(el('h3','','Đánh giá chuyên viên'));if(c.review)form.append(el('p','hint',`Đánh giá đã lưu: ${c.review} · ${c.reviewNote||'Không có ghi chú'}`));
   const select=el('select');select.id='review-label';const title=el('label','','Nhãn đánh giá');title.htmlFor=select.id;for(const [value,text]of [['','Chọn nhãn đánh giá'],['checked','Đã kiểm tra'],['follow_up','Cần theo dõi'],['false_alarm','Báo nhầm']]){const o=el('option','',text);o.value=value;select.append(o);}select.value=c.review||'';form.append(title,select);
   const note=input(form,'review-note','Ghi chú (tối đa 1.000 ký tự)','text',c.reviewNote||'');note.input.required=false;note.input.maxLength=1000;
   const feedback=el('p');feedback.setAttribute('role','status');form.append(feedback);
   action(form,'Lưu đánh giá',async()=>{if(!select.value)throw Error('Hãy chọn nhãn đánh giá trước khi lưu.');await cases.review(id,{review:select.value,note:note.input.value},scope);await open(id);toast('Đã lưu đánh giá và ghi vào dòng thời gian.');});detail.append(form);detail.setAttribute('tabindex','-1');detail.focus({preventScroll:true});detail.scrollIntoView({block:'start'});
  }catch(error){if(version!==generation)return;if(error.status===403){scope=undefined;scopeSelect.value='';scopeSelect.hidden=true;scopeLabel.hidden=true;rows=(await cases.list()).cases;renderQueue();}detail.replaceChildren(empty('Chưa tải được ca',error.message));action(detail,'Thử lại',()=>open(id));}
 }
 return root;
}
