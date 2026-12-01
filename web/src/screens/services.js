import * as api from '../api.js';
import {page,input,action,el,link} from './shared.js';
import {money,dateTime} from '../format.js';
import {startPayment} from '../payment-code.js';
function select(root,id,label,options){
 const wrap=el('div','field'),title=el('label','',label),node=el('select');title.htmlFor=id;node.id=id;
 for(const [value,text] of options){const option=el('option','',text);option.value=value;node.append(option);}wrap.append(title,node);root.append(wrap);return node;
}
function amountValue(field,max=Number.MAX_SAFE_INTEGER,min=1){const value=Number(field.input.value);if(!Number.isSafeInteger(value)||value<min||value>max){field.setError(`Nhập số tiền nguyên từ ${money(min)} đến ${money(max)}.`);return null;}return value;}
export async function bills(){
 const root=page('Hóa đơn'),{billers}=await api.billers();
 const biller=select(root,'biller','Đơn vị',billers.map(b=>[b.id,b.name])),code=input(root,'customer-code','Mã khách hàng');code.input.inputMode='numeric';code.input.maxLength=12;
 const result=el('section','card stack');result.hidden=true;
 const clear=()=>{result.replaceChildren();result.hidden=true;};code.input.addEventListener('input',clear);biller.addEventListener('change',clear);
 action(root,'Tra hóa đơn',async()=>{clear();if(!/^\d{6,12}$/.test(code.input.value)){code.setError('Mã khách hàng cần 6–12 chữ số.');return;}const selected=biller.value,customer=code.input.value,bill=await api.lookupBill(selected,customer);if(selected!==biller.value||customer!==code.input.value)return;
  const company=billers.find(b=>b.id===selected);result.hidden=false;result.append(el('h2','',company.name),el('p','',`Mã hóa đơn: ${bill.billId}`),el('p','',`Kỳ: ${bill.period}`),el('p','',`Đến hạn: ${dateTime(bill.dueAt)}`),el('p','balance',money(bill.amount)));
  action(result,'Thanh toán',()=>startPayment({number:company.accountNumber,amount:bill.amount,note:`HD ${bill.billId}`}));
 });root.append(result);return root;
}
export async function loan(){
 const root=page('Vay nhanh'),body=el('section','card stack');root.append(el('p','notice','Khoản vay và lãi suất chỉ để minh họa trong sandbox.'),body);
 async function draw(){const offer=await api.loanOffer();body.replaceChildren();const current=offer.activeLoan;
  if(current){body.append(el('h2','','Khoản vay đang có'),el('p','',`Dư nợ: ${money(current.outstanding)}`),el('p','',`Trả hằng tháng: ${money(current.monthlyPayment)}`));
   const amount=input(body,'repay-amount','Số tiền trả nợ','number'),pin=input(body,'repay-pin','PIN 6 số','password');pin.input.maxLength=6;pin.input.inputMode='numeric';
   action(body,'Trả nợ',async()=>{const value=amountValue(amount,current.outstanding);if(value===null)return;if(!/^\d{6}$/.test(pin.input.value)){pin.setError('PIN cần 6 chữ số.');return;}await api.repay(current.id,{amount:value,pin:pin.input.value});pin.input.value='';await draw();root.append(el('p','notice','Đã trả nợ.'));});return;
  }
  body.append(el('p','',`Hạn mức: ${money(offer.minAmount)} – ${money(offer.maxAmount)}`),el('p','',`Lãi suất minh họa: ${offer.annualRatePercent}%/năm`));
  const amount=input(body,'loan-amount','Số tiền vay','number',String(offer.minAmount)),term=select(body,'loan-term','Kỳ hạn',offer.terms.map(t=>[t,`${t} tháng`])),estimate=el('p','notice');body.append(estimate);
  const update=()=>{const principal=Number(amount.input.value),months=Number(term.value),rate=offer.annualRatePercent/1200;const payment=rate?principal*rate/(1-Math.pow(1+rate,-months)):principal/months;estimate.textContent=Number.isFinite(payment)&&payment>0?`Ước tính trả hằng tháng: ${money(Math.ceil(payment))}. Số chính thức được xác định khi giải ngân.`:'Nhập số tiền để xem ước tính.';};amount.input.addEventListener('input',update);term.addEventListener('change',update);update();
  const pin=input(body,'loan-pin','PIN xác nhận 6 số','password');pin.input.maxLength=6;pin.input.inputMode='numeric';
  action(body,'Xác nhận vay',async()=>{const value=amountValue(amount,offer.maxAmount,offer.minAmount);if(value===null)return;if(!/^\d{6}$/.test(pin.input.value)){pin.setError('PIN cần 6 chữ số.');return;}await api.borrow({amount:value,termMonths:Number(term.value),pin:pin.input.value});pin.input.value='';await draw();root.append(el('p','notice','Đã giải ngân vào tài khoản.'));});
 }await draw();return root;
}
export async function lock(){
 const root=page('Khóa khẩn cấp'),session=await api.me(),body=el('section','card stack');let locked=!!session.accounts[0].userLocked;
 root.append(el('p','','Khóa để chặn mọi lệnh chuyển tiền đi cho đến khi bạn tự mở lại.'),body);
 const draw=()=>{body.replaceChildren(el('h2','',locked?'Đã khóa chuyển tiền':'Chuyển tiền đang mở'));
  if(!locked){action(body,'Khóa chuyển tiền',async()=>{if(!window.confirm('Khóa mọi lệnh chuyển tiền đi ngay?'))return;locked=(await api.lockAccount()).userLocked;draw();});return;}
  const guest=session.user.kind==='guest',secret=input(body,'unlock-secret',guest?'PIN dùng thử':'Mật khẩu','password');if(guest){secret.input.inputMode='numeric';secret.input.maxLength=6;}
  action(body,'Mở khóa',async()=>{if(!secret.input.value){secret.setError('Nhập thông tin xác nhận.');return;}const result=await api.unlockAccount(guest?{pin:secret.input.value}:{password:secret.input.value});secret.input.value='';locked=result.userLocked;draw();});
 };draw();root.append(link('Về trang chủ','home'));return root;
}
export async function report(){
 const root=page('Báo lừa đảo'),number=input(root,'report-number','Số tài khoản');number.input.inputMode='numeric';let verified=null;const name=el('p','notice');name.hidden=true;root.append(name);
 number.input.addEventListener('input',()=>{verified=null;name.hidden=true;});
 action(root,'Tra tên',async()=>{const value=number.input.value,row=await api.lookup(value);if(value!==number.input.value)return;verified=value;name.textContent=row.displayName;name.hidden=false;},'secondary');
 const category=select(root,'report-category','Loại báo cáo',[['impersonation','Giả danh'],['investment','Đầu tư'],['job','Việc làm'],['romance','Tình cảm'],['other','Khác']]),note=input(root,'report-note','Ghi chú tùy chọn');note.input.required=false;note.input.maxLength=500;
 action(root,'Gửi báo cáo',async()=>{if(verified!==number.input.value){number.setError('Tra tên tài khoản trước khi gửi.');return;}const result=await api.reportAccount({accountNumber:verified,category:category.value,note:note.input.value});root.replaceChildren(el('h1','','Đã nhận báo cáo'),el('p','notice',`Mã báo cáo: ${result.id}. TechIn Bank đã ghi nhận thông tin.`),link('Về trang chủ','home'));});return root;
}
export async function limits(){
 const root=page('Hạn mức'),data=await api.limits();
 for(const [label,max,used] of [['Chuyển tiền trong ngày',data.transferPerDay,data.transferUsedToday],['Nạp thử trong ngày',data.topupPerDay,data.topupUsedToday]]){const card=el('section','card stack'),bar=el('progress');bar.max=Math.max(1,max);bar.value=used;bar.setAttribute('aria-label',label);card.append(el('h2','',label),el('p','',`${money(used)} / ${money(max)}`),bar);root.append(card);}
 root.append(el('p','',`Ngưỡng OTP: ${money(data.otpFrom)}`),el('p','',`Ngưỡng hỏi thêm: ${money(data.askFrom)}`));return root;
}
