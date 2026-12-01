import * as api from '../api.js';
import {page,input,action,el} from './shared.js';
import {money} from '../format.js';
import {paymentCode,parsePaymentCode,startPayment} from '../payment-code.js';
export async function scan(){
 const root=page('Quét QR'),code=input(root,'payment-code','Dán mã nhận tiền');
 const accept=async text=>{try{const value=parsePaymentCode(text);await api.lookup(value.number);if(root.isConnected)startPayment(value);}catch(e){code.setError(api.errorMessage(e));}};
 action(root,'Dùng mã',()=>accept(code.input.value));
 root.append(el('h2','','Mã mẫu'));
 for(const row of (await api.sandbox.directory()).slice(0,3))action(root,row.displayName,()=>{code.input.value=paymentCode({number:row.number});return accept(code.input.value);},'secondary');
 let stream,timer,closed=false;
 const stop=()=>{closed=true;clearTimeout(timer);stream?.getTracks().forEach(track=>track.stop());};window.addEventListener('pagehide',stop,{once:true});root.dispose=()=>{stop();window.removeEventListener('pagehide',stop);};
 if('BarcodeDetector' in globalThis&&navigator.mediaDevices?.getUserMedia){
  const video=el('video','scan-preview');video.muted=true;video.playsInline=true;video.hidden=true;root.append(video);
  action(root,'Dùng camera',async()=>{
   stream?.getTracks().forEach(track=>track.stop());clearTimeout(timer);
   const detector=new BarcodeDetector({formats:['qr_code']});
   stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'},audio:false});
   if(closed){stop();return;}video.srcObject=stream;video.hidden=false;await video.play();
   const detect=async()=>{if(closed)return;try{const rows=await detector.detect(video);if(rows.length){code.input.value=rows[0].rawValue;stream?.getTracks().forEach(track=>track.stop());video.hidden=true;await accept(code.input.value);return;}}catch(e){code.setError('Chưa đọc được camera. Hãy dán mã nhận tiền.');stop();return;}if(!closed)timer=setTimeout(detect,500);};await detect();
  },'secondary');
 }
 return root;
}
export async function receive(){
 const account=(await api.me()).accounts[0],root=page('Nhận tiền');root.append(el('p','account-number',account.number));
 const amount=input(root,'receive-amount','Số tiền tùy chọn','number'),note=input(root,'receive-note','Lời nhắn tùy chọn');amount.input.required=false;amount.input.min='1';amount.input.step='1';note.input.required=false;note.input.maxLength=200;
 const output=el('p','notice payment-code');root.append(output);
 const update=()=>{const raw=amount.input.value;if(raw&&(!Number.isSafeInteger(Number(raw))||Number(raw)<=0)){amount.setError('Nhập số tiền nguyên dương.');output.textContent='';return;}output.textContent=paymentCode({number:account.number,amount:raw,note:note.input.value});};
 amount.input.addEventListener('input',update);note.input.addEventListener('input',update);update();
 action(root,'Sao chép mã',async()=>{if(!output.textContent)throw Error('Kiểm tra số tiền trước khi sao chép.');await navigator.clipboard.writeText(output.textContent);root.append(el('p','hint','Đã sao chép mã nhận tiền.'));});return root;
}
export async function otp(){
 const root=page('Smart OTP'),list=el('div','stack'),error=el('p','field-error');error.setAttribute('role','status');root.append(list,error);let rows=[],closed=false,busy=false;
 const draw=()=>{list.replaceChildren();for(const row of rows.filter(r=>r.expiresAt>Date.now())){const card=el('section','card stack');card.append(el('h2','numeric',row.code),el('p','',`Lệnh ${row.transferId}`),el('p','',money(row.amount)),el('p','hint',`Còn ${Math.max(0,Math.ceil((row.expiresAt-Date.now())/1000))} giây`));list.append(card);}if(!list.children.length)list.append(el('p','notice','Chưa có mã đang hiệu lực. Bắt đầu chuyển tiền và yêu cầu OTP ở bước xác nhận.'));};
 const refresh=async()=>{if(busy||closed)return;busy=true;try{const data=await api.sandbox.otpInbox();if(!closed){rows=await Promise.all(data.map(async row=>({...row,amount:row.amount??(await api.getTransfer(row.transferId)).amount})));if(closed)return;error.textContent='';draw();}}catch(e){if(!closed)error.textContent=api.errorMessage(e);}finally{busy=false;}};
 await refresh();const refreshTimer=setInterval(refresh,5000),countdown=setInterval(draw,1000);root.dispose=()=>{closed=true;clearInterval(refreshTimer);clearInterval(countdown);};return root;
}
