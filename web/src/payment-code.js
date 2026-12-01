let prefill=null;
export function paymentCode({number,amount,note}) {
 const params=new URLSearchParams({acc:number});
 if(amount!==''&&amount!=null)params.set('amount',String(amount));
 if(note)params.set('note',note);
 return 'techinbank://pay?'+params;
}
export function parsePaymentCode(text) {
 let url;try{url=new URL(text.trim());}catch{throw Error('Mã nhận tiền không hợp lệ.');}
 const number=url.searchParams.get('acc'),raw=url.searchParams.get('amount'),note=url.searchParams.get('note')||'';
 if(url.protocol!=='techinbank:'||url.host!=='pay'||url.pathname||url.hash||!/^\d{6,20}$/.test(number||'')||[...url.searchParams.keys()].some(k=>!['acc','amount','note'].includes(k)||url.searchParams.getAll(k).length!==1)||note.length>200||(raw!==null&&(!/^\d+$/.test(raw)||!Number.isSafeInteger(Number(raw))||Number(raw)<=0)))throw Error('Mã nhận tiền không hợp lệ. Kiểm tra tài khoản, số tiền và lời nhắn.');
 return {number,amount:raw===null?'':Number(raw),note};
}
export function startPayment(value){prefill=value;location.hash='/transfer';}
export function takePrefill(){const value=prefill;prefill=null;return value;}
