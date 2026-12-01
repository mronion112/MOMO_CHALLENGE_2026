import {takePrefill} from '../payment-code.js';
import * as api from '../api.js';
import * as telemetry from '../telemetry.js';
import {page,input,action,message,el,button,link} from './shared.js';
import {icon} from '../icons.js';
import {steps,backButton,recipient,pinBoxes,restriction,formError} from '../components.js';
import {money,dateTime} from '../format.js';
export async function transfer(){
 const root=page('Chuyển tiền'),account=(await api.me()).accounts[0];
 let contacts=await api.beneficiaries.list();
 const directory=await api.sandbox.directory();
 let confirmation=null;
 let stage=0,payee=null,number='',amount='',note='',pin='',otp='',draft=null,outcome=null,busy=false,uncertain=false;
 const body=el('div','stack');root.append(body);telemetry.reset();
 const prefill=takePrefill();if(prefill){number=prefill.number;payee=await api.lookup(number);amount=String(prefill.amount||'');note=prefill.note||'';stage=1;}
 const isRestricted=restriction(root,account);
 const recoveryId=sessionStorage.getItem('bank-last-transfer');
 if(recoveryId){const recovery=el('section','notice stack');recovery.append(el('p','','Có lệnh từ lượt trước. Kiểm tra trạng thái trước khi tạo lệnh mới.'));action(recovery,'Kiểm tra giao dịch trước',()=>run(async()=>{outcome=await api.getTransfer(recoveryId);draft=outcome;number=outcome.to.number;payee=outcome.to;draft={...outcome,requirements:{pin:true,otp:outcome.otpRequired}};amount=String(outcome.amount);note=outcome.note;recovery.remove();await routeResult();}),'secondary');root.insertBefore(recovery,body);}
 function go(next){if(stage===2&&next<2)telemetry.editReturn();stage=next;draw();}
 async function run(fn){if(busy||uncertain)return;if(isRestricted()&&stage<5){draw();return;}busy=true;telemetry.setBusy(true);try{await fn();}catch(e){const alert=body.querySelector('[role=alert]')||message(body);formError(body,alert,api.errorMessage(e));if(draft&&(!e.status||e.status>=500)){uncertain=true;telemetry.setBusy(true);action(body,'Thử lại cùng thao tác',async()=>{uncertain=false;await run(fn);});}}finally{busy=false;telemetry.setBusy(uncertain);}}
 async function routeResult(){
  const fresh=await api.me(); Object.assign(account,fresh.accounts[0]);
  if(outcome.balance == null) outcome.balance=account.balance;
  if(['completed','held','cancelled'].includes(outcome.status)) sessionStorage.removeItem('bank-last-transfer');
  if(outcome.risk?.action==='step_up'&&outcome.status==='draft'){draft=outcome;await api.requestOtp(draft.id);stage=4;}
  else if(outcome.status==='draft'){draft={...draft,...outcome};stage=3;}
  else stage=5;
  draw();
 }
 async function confirm(){
  confirmation ||= {pin,otp:otp||undefined,features:telemetry.features()};
  try { outcome=await api.confirmTransfer(draft.id,confirmation); confirmation=null; }
  catch(error) { if(error.status && error.status<500) confirmation=null; throw error; }
  await routeResult();
 }
 function draw(){
  body.replaceChildren();telemetry.setAuxiliary(false);telemetry.setPhase(stage===1?'amount':stage===2?'review':null);
  if(isRestricted()&&stage<5){body.append(el('p','','Chuyển tiền đang bị khóa. Kiểm tra trạng thái tại mục Khóa khẩn cấp hoặc chờ hết thời gian hạn chế.'),button('Kiểm tra lại',()=>draw(),'secondary'),link('Về trang chủ','home'));return;}
  if(stage<5)body.append(steps(['Người nhận','Số tiền','Xem lại','PIN','OTP'],stage));message(body);
  if(stage<5)body.prepend(backButton(()=>{if(busy||uncertain)return;if(stage===0)location.hash='/home';else go(stage-1);}));
  if(stage===0){
   body.append(el('h2','','Chọn người nhận'));
   for(const [title,list] of [['Danh bạ đã lưu',contacts],['Tài khoản mẫu',directory]]){body.append(el('h3','',title));for(const p of list)body.append(recipient(p,()=>run(async()=>{telemetry.clearPayee();number=p.number;payee=await api.lookup(number);draw();}),!contacts.some(c=>c.number===p.number)));}
   const f=input(body,'toNumber','Số tài khoản','text',number);f.input.inputMode='numeric';f.input.addEventListener('input',()=>telemetry.passiveInput('payee'));f.input.addEventListener('paste',()=>telemetry.passivePaste());f.input.addEventListener('input',()=>{number=f.input.value;payee=null;draft=null;const old=body.querySelector('#payee');old?.remove();});
   action(body,'Tra tên',()=>run(async()=>{payee=await api.lookup(number);draw();}));
   if(payee){const box=el('section','notice stack');box.id='payee';box.append(el('p','',payee.displayName));if(payee.warning)box.append(el('p','',payee.warning));box.append(button('Tiếp tục',()=>go(1)));body.append(box);}
  }else if(stage===1){
   body.append(el('h2','','Số tiền và lời nhắn'),el('p','',`Số dư khả dụng: ${money(account.balance)}`));
   const a=input(body,'amount','Số tiền (đồng)','text',amount?Number(amount).toLocaleString('vi-VN'):''),n=input(body,'note','Lời nhắn','text',note);n.input.required=false;n.input.maxLength=200;a.input.inputMode='numeric';a.input.classList.add('amount-input');const presets=el('div','amount-presets');for(const value of [100000,500000,1000000])presets.append(button(money(value),()=>{amount=String(value);a.input.value=value.toLocaleString('vi-VN');draft=null;telemetry.startAmount();telemetry.meaningful();},'secondary'));a.node.after(presets);
   a.input.addEventListener('focus',event=>{if(event.isTrusted){telemetry.startAmount();telemetry.meaningful();}});
   a.input.addEventListener('input',()=>telemetry.passiveInput('amount'));
   a.input.addEventListener('input',event=>{const caret=a.input.selectionStart;const before=a.input.value.slice(0,caret).replace(/\D/g,'').length;amount=a.input.value.replace(/\D/g,'').slice(0,15);a.input.value=amount?Number(amount).toLocaleString('vi-VN'):'';let pos=0,count=0;while(pos<a.input.value.length&&count<before){if(/\d/.test(a.input.value[pos]))count++;pos++;}a.input.setSelectionRange(pos,pos);draft=null;if(event.isTrusted){telemetry.startAmount();telemetry.meaningful();}});n.input.addEventListener('input',()=>{note=n.input.value;draft=null;});
   action(body,'Xem lại',()=>run(async()=>{if(!Number.isSafeInteger(Number(amount))||Number(amount)<=0){a.setError('Nhập số tiền nguyên dương.');return;}draft=await api.createTransfer({fromAccountId:account.id,toNumber:number,amount:Number(amount),note});sessionStorage.setItem('bank-last-transfer',draft.id);go(2);}));
  }else if(stage===2){
   const receipt=el('section','card receipt stack');receipt.append(el('h2','','Xem lại giao dịch'),el('p','balance numeric',money(Number(amount))));for(const [label,value]of [['Người nhận',payee.displayName],['Số tài khoản',number],['Từ tài khoản',account.name],['Phí','0 ₫'],['Lời nhắn',note||'Không có lời nhắn']]){const row=el('div','receipt-row');row.append(el('span','muted',label),el('strong','',value));receipt.append(row);}receipt.append(el('p',payee.warning?'badge risk-verify':'badge',payee.warning?'Người nhận có cảnh báo':contacts.some(c=>c.number===number)?'Người nhận đã lưu':'Người nhận mới'));body.append(receipt);
   action(body,'Tra hóa đơn mẫu',()=>{telemetry.setAuxiliary(true);const panel=el('section','card stack');panel.setAttribute('role','region');panel.setAttribute('aria-label','Hóa đơn hư cấu');panel.append(el('h2','','Hóa đơn mẫu · hoàn toàn hư cấu'),el('p','','Chỉ dùng đối chiếu trong mô phỏng, không phải hóa đơn thật.'));for(const [label,value] of [['Đơn vị nhận',payee.displayName],['Tài khoản',number],['Số tiền mẫu',money(2000000)],['Nội dung','Thanh toán dịch vụ mẫu tháng 12']])panel.append(el('p','',`${label}: ${value}`));panel.append(button('Quay lại xem giao dịch',()=>{panel.remove();body.hidden=false;telemetry.setAuxiliary(false);body.querySelector('.receipt').focus();},'secondary'));receipt.tabIndex=-1;body.hidden=true;root.append(panel);panel.tabIndex=-1;panel.focus();},'secondary');
   action(body,'Nhập PIN',()=>go(3));
  }else if(stage===3){
   body.append(el('h2','','Xác nhận bằng PIN'),el('p','hint',api.demoPin ? `PIN dùng thử: ${api.demoPin}` : 'Nhập PIN đã tạo cho tài khoản.'));
   const p=pinBoxes(body,pin,value=>{pin=value;});
   action(body,'Xác nhận PIN',()=>run(async()=>{if(!/^\d{6}$/.test(pin)){p.setError('PIN cần đúng 6 chữ số.');return;}if(draft.requirements.otp){await api.requestOtp(draft.id);go(4);}else await confirm();}));
  }else if(stage===4){
   const stateIcon=el('div','result-icon risk-step_up');stateIcon.append(icon('step_up'));body.append(stateIcon,el('h2','','Xác nhận OTP'));if(outcome?.risk?.action==='step_up')body.append(riskAlert('step_up','Cần xác nhận bổ sung','Giao dịch cần thêm một bước bảo vệ',outcome.risk.reason||outcome.risk.reasons?.[0]?.text||'TechIn Bank cần thêm một bước xác nhận','Tiền chưa được chuyển.'));
   const o=input(body,'otp','OTP 6 số','text',otp);o.input.maxLength=6;o.input.inputMode='numeric';o.input.addEventListener('input',()=>{otp=o.input.value;});
   const inbox=el('section','card stack');inbox.append(el('h3','','Hộp OTP mô phỏng'));body.append(inbox);
   const refresh=async()=>{const rows=await api.sandbox.otpInbox();if(!inbox.isConnected)return;inbox.replaceChildren(el('h3','','Hộp OTP mô phỏng'));for(const row of rows.filter(r=>r.transferId===draft.id))inbox.append(el('p','',`${row.code} · hết hạn ${dateTime(row.expiresAt)}`));};
   refresh().catch(e=>{inbox.append(el('p','',e.message));});
   action(body,'Gửi lại OTP',()=>run(async()=>{await api.requestOtp(draft.id);await refresh();}),'secondary');action(body,'Xác nhận chuyển tiền',()=>run(confirm));
  }else renderResult();
  if(root.isConnected){const heading=body.querySelector('h2')||root.querySelector('h1');heading.tabIndex=-1;heading.focus({preventScroll:true});}
 }
 function renderResult(){
  telemetry.setPhase(null);const t=outcome;
  if(t.status==='completed'){const stateIcon=el('div','result-icon risk-continue');stateIcon.append(icon('continue'));body.append(stateIcon,el('h2','','Chuyển tiền hoàn tất'),el('p','',`Số dư mới: ${money(t.balance)}`));}
  else if(t.status==='held'&&t.risk?.action!=='block'){
   body.append(riskAlert('hold','Giao dịch đang được giữ','Đã dừng để kiểm tra — tiền chưa rời tài khoản',t.risk?.reason||t.risk?.reasons?.[0]?.text||'Cần kiểm tra thêm trước khi tiếp tục.','Số dư không thay đổi.'),el('p','','Hãy tự gọi kênh chính thức của ngân hàng hoặc đơn vị liên quan; không dùng số do người đang yêu cầu chuyển tiền cung cấp.'));
  }
  else if(t.risk?.action==='block'){
   body.append(riskAlert('block','Tạm bảo vệ tài khoản','Tạm khóa chuyển tiền',t.risk?.reason||t.risk?.reasons?.[0]?.text||'Có dấu hiệu cần bảo vệ tài khoản.',`Lệnh chưa thực hiện · Số dư không thay đổi · Có thể thử lại sau ${dateTime(t.restrictedUntil)}.`));
  }
  else if(t.status==='verify'){
   body.append(riskAlert('verify','Vui lòng kiểm tra trước','Dừng một nhịp để xác minh',t.risk?.reason||t.risk?.reasons?.[0]?.text||'Hãy xác minh người nhận qua kênh chính thức.','Tiền chưa rời tài khoản. Việc hỏi thêm không có nghĩa người nhận là người lừa đảo.'),el('p','risk-alert-question','Có ai tự xưng là công an, ngân hàng hoặc người quen, yêu cầu bạn chuyển gấp hay giữ bí mật không?'));
   const respond=async(choice,answer)=>{outcome=await api.respondTransfer(t.id,{choice,answer});await routeResult();};
   action(body,'Dừng lại',()=>run(()=>respond('hold',undefined)));
   action(body,'Có',()=>run(()=>respond('hold','yes')),'secondary');action(body,'Chưa chắc',()=>run(()=>respond('hold','unsure')),'secondary');
   action(body,'Không',()=>{if(body.querySelector('#self-confirm'))return;const wrap=el('div','stack');const label=el('label','check-row','Tôi đã tự kiểm tra người nhận qua kênh chính thức và muốn tiếp tục.');const check=el('input');check.type='checkbox';check.id='self-confirm';label.prepend(check);wrap.append(label);const next=action(wrap,'Tôi xác nhận tiếp tục',()=>run(()=>respond('verified','no')),'secondary');next.disabled=true;check.addEventListener('change',()=>{next.disabled=!check.checked;});body.append(wrap);},'secondary');
  }else if(t.status==='cancelled')body.append(el('h2','','Giao dịch đã hủy'));
  if(t.status==='completed'&&!contacts.some(c=>c.number===number)){const save=el('section','card stack');save.append(el('h3','','Lưu người nhận vào danh bạ?'));const nickname=input(save,'save-nickname','Tên gợi nhớ','text',payee.displayName);nickname.input.maxLength=40;action(save,'Lưu người nhận',()=>run(async()=>{await api.beneficiaries.add({toNumber:number,nickname:nickname.input.value});contacts=await api.beneficiaries.list();draw();}));body.append(save);}
  body.append(el('p','hint',`Mã ca: ${t.id}`),link('Về trang chủ','home'));
 }
 draw();return root;
}

function riskAlert(state,label,title,detail,status){
 const panel=el('section',`risk-alert risk-alert-${state}`);panel.setAttribute('role','alert');
 const mark=el('span','risk-alert-mark');mark.append(icon(state));
 const content=el('div','risk-alert-content');content.append(el('p','risk-alert-label',label),el('h2','',title),el('p','risk-alert-detail',detail),el('p','risk-alert-status',status));
 panel.append(mark,content);return panel;
}
