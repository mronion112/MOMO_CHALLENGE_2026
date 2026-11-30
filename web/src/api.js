// DỮ LIỆU MẪU C3–C5. Không gọi mạng. Phiên fixture trong sessionStorage;
// mật khẩu/PIN chỉ ở bộ nhớ, không phải xác thực thật.
export const MOCK = true;
const key='nhip-an-bank-mock';
const copy=v=>structuredClone(v);
const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status});};
let db=JSON.parse(globalThis.sessionStorage?.getItem(key)||'null');
let secret='sample-only-123', pinCode='123456';
const directory=[['0000000202','Lam Chi'],['0000000303','Trường Mầm'],['0000000404','Điện Vườn Mây'],['0000000505','Tài khoản cảnh báo A'],['0000000606','Tài khoản cảnh báo B']].map(([number,displayName],i)=>({number,displayName,warning:i>2?'Tài khoản nằm trong danh sách cảnh báo mô phỏng.':null}));
function save(){globalThis.sessionStorage?.setItem(key,JSON.stringify(db));}
function session(){if(!db?.active)fail('Phiên đã kết thúc. Vui lòng đăng nhập lại.',401);}
function snapshot(){return copy({user:db.user,accounts:[db.account],unread:db.notices.filter(n=>!n.readAt).length});}
function notice(title,body,transferId=null){db.notices.unshift({id:crypto.randomUUID(),title,body,transferId,createdAt:Date.now(),readAt:null});}
function initialize(username='minh_an',displayName='Minh An',kind='guest'){
 globalThis.sessionStorage?.removeItem('bank-last-transfer');
 db={active:true,user:{id:'sample-user',username,displayName,kind},account:{id:'sample-account',number:'0000000101',name:displayName,balance:20000000},rows:[],transfers:{},contacts:[{id:'saved-lam',...directory[0],nickname:'Người thân'}],notices:[],otps:[]};
 for(let i=0;i<25;i++)db.rows.push({id:`entry-${i}`,transferId:`sample-${i}`,direction:i%2?'debit':'credit',amount:100000+i*10000,balanceAfter:20000000-i*10000,counterparty:directory[0],note:i%2?'Sinh hoạt':'Tiền mẫu',createdAt:Date.now()-i*86400000});
 notice('Chào mừng','Bạn đang dùng dữ liệu mẫu.');save();return snapshot();
}
function account(id){session();if(id!==db.account.id)fail('Không tìm thấy tài khoản.',404);}
function amountCheck(amount){if(!Number.isSafeInteger(amount)||amount<=0)fail('Nhập số tiền nguyên dương.');}
function transfer(id){session();const t=db.transfers[id];if(!t)fail('Không tìm thấy giao dịch.',404);return t;}
function result(t){return copy({...t,balance:db.account.balance});}
function complete(t){
 if(t.status==='completed')return result(t);if(t.amount>db.account.balance)fail('Số dư không đủ.');
 db.account.balance-=t.amount;t.status='completed';
 db.rows.unshift({id:crypto.randomUUID(),transferId:t.id,direction:'debit',amount:t.amount,balanceAfter:db.account.balance,counterparty:t.payee,note:t.note,createdAt:Date.now()});
 notice('Chuyển tiền hoàn tất',t.payee.displayName,t.id);save();return result(t);
}
export async function guest(){secret='sample-only-123';pinCode='123456';return initialize();}
export async function register({username,displayName,password,pin}){
 if(!/^[a-z0-9_]{3,20}$/.test(username)||!displayName?.trim()||password.length<10||!/^\d{6}$/.test(pin))fail('Thông tin đăng ký chưa hợp lệ.');
 secret=password;pinCode=pin;return initialize(username,displayName,'member');
}
export async function login({username,password}){if(password!==secret||username!==(db?.user.username||'minh_an'))fail('Tên đăng nhập hoặc mật khẩu chưa đúng.',401);if(!db)return initialize(username,'Minh An','member');db.active=true;save();return snapshot();}
export async function logout(){session();const value=snapshot();db.active=false;globalThis.sessionStorage?.removeItem('bank-last-transfer');save();return value;}
export async function logoutAll(){return logout();}
export async function me(){session();return snapshot();}
export async function lookup(number){session();const p=directory.find(p=>p.number===number);if(!p)fail('Không tìm thấy số tài khoản mẫu.',404);return copy(p);}
export async function entries(accountId,{cursor,from,to,direction,min,max,q}={}){
 account(accountId);const rows=db.rows.filter(r=>(!direction||r.direction===direction)&&(!from||r.createdAt>=Number(from))&&(!to||r.createdAt<=Number(to))&&(min==null||r.amount>=min)&&(max==null||r.amount<=max)&&(!q||`${r.counterparty.displayName} ${r.note}`.toLocaleLowerCase('vi').includes(q.toLocaleLowerCase('vi'))));
 const start=Number(cursor)||0;return copy({entries:rows.slice(start,start+10),nextCursor:start+10<rows.length?String(start+10):null});
}
export async function topup({accountId,amount}){account(accountId);amountCheck(amount);if(amount>50000000)fail('Mỗi lần nạp thử tối đa 50 triệu đồng.');db.account.balance+=amount;const id=crypto.randomUUID();db.rows.unshift({id,transferId:id,direction:'credit',amount,balanceAfter:db.account.balance,counterparty:{number:'NGUON-NAP-THU',displayName:'Nguồn nạp thử'},note:'Nạp thử',createdAt:Date.now()});notice('Nạp thử thành công','Số dư mẫu đã cập nhật.',id);save();return{id,balance:db.account.balance};}
export async function createTransfer({fromAccountId,toNumber,amount,note}){
 account(fromAccountId);amountCheck(amount);if(db.restrictedUntil>Date.now())fail('Chuyển tiền đang tạm khóa.',423);if(amount>db.account.balance)fail('Số dư không đủ.');
 const payee=await lookup(toNumber);payee.isNew=!db.contacts.some(c=>c.number===toNumber)&&!db.rows.some(r=>r.direction==='debit'&&r.counterparty.number===toNumber);
 const t={id:crypto.randomUUID(),status:'draft',payee,requirements:{pin:true,otp:payee.isNew||amount>=10000000},fromAccountId,amount,note,createdAt:Date.now()};db.transfers[t.id]=t;save();return copy(t);
}
export async function requestOtp(id){const t=transfer(id);if(!['draft','verify'].includes(t.status))fail('Giao dịch đã kết thúc.');const expiresAt=Date.now()+120000;db.otps=db.otps.filter(o=>o.transferId!==id);db.otps.push({transferId:id,code:'246810',expiresAt});save();return{expiresAt};}
export async function confirmTransfer(id,{pin,otp,features}){
 const t=transfer(id);if(['completed','held','cancelled'].includes(t.status))return result(t);if(pin!==pinCode)fail('PIN chưa đúng. Hãy nhập lại.',401);
 if(t.requirements.otp){const c=db.otps.find(o=>o.transferId===id);if(!c||c.expiresAt<Date.now()||c.code!==otp)fail('OTP chưa đúng hoặc đã hết hạn.',401);}
 const action=t.amount===9999999?'block':t.amount===7777777?'hold':t.payee.warning?'verify':t.amount===5555555&&!t.requirements.otp?'step_up':'continue';
 t.risk={action,score:action==='continue'?10:75,reasons:action==='continue'?[]:[{code:'MOCK_REVIEW',points:75,text:'Tín hiệu kiểm tra mô phỏng.'}]};t.assessment={risk:t.risk};void features;
 if(action==='step_up')t.requirements.otp=true;if(action==='verify')t.status='verify';if(action==='hold')t.status='held';if(action==='block'){t.status='cancelled';t.restrictedUntil=Date.now()+900000;db.restrictedUntil=t.restrictedUntil;}
 db.otps=db.otps.filter(o=>o.transferId!==id);save();
 const response=action==='continue'?complete(t):result(t);
 // Fixture mất phản hồi sau xử lý: chỉ getTransfer mới xác nhận được kết quả.
 if(t.note==='MẪU: mất phản hồi'&&!t.mockLostResponse){t.mockLostResponse=true;save();fail('Mất phản hồi mô phỏng. Chưa xác định kết quả; hãy kiểm tra trạng thái.',503);}
 return response;
}
export async function respondTransfer(id,{choice,answer}){const t=transfer(id);if(['held','completed','cancelled'].includes(t.status))return result(t);if(choice==='hold'){t.status='held';t.answer=answer;save();return result(t);}if(choice==='verified'&&answer==='no'&&t.status==='verify'){t.answer=answer;return complete(t);}fail('Phản hồi chưa hợp lệ.');}
export async function getTransfer(id){return result(transfer(id));}
export const beneficiaries={
 async list(){session();return copy(db.contacts);},
 async add({toNumber,nickname}){const p=await lookup(toNumber);if(db.contacts.some(c=>c.number===toNumber))fail('Người nhận đã có trong danh bạ.',409);const c={...p,id:crypto.randomUUID(),nickname:nickname.trim()||p.displayName};db.contacts.push(c);save();return copy(c);},
 async rename(id,nickname){session();const c=db.contacts.find(c=>c.id===id);if(!c)fail('Không tìm thấy liên hệ.',404);if(!nickname.trim())fail('Nhập tên gợi nhớ.');c.nickname=nickname.trim();save();return copy(c);},
 async remove(id){session();if(!db.contacts.some(c=>c.id===id))fail('Không tìm thấy liên hệ.',404);db.contacts=db.contacts.filter(c=>c.id!==id);save();return{ok:true};}
};
export const notifications={async list({after}={}){session();return copy(db.notices.filter(n=>!after||n.createdAt>Number(after)));},async markRead({ids,all}){session();for(const n of db.notices)if(all||ids?.includes(n.id))n.readAt=Date.now();save();return{ok:true};}};
export const sandbox={async directory(){session();return copy(directory);},async otpInbox(){session();return copy(db.otps);}};
export async function changePassword({current,next}){session();if(current!==secret)fail('Mật khẩu hiện tại chưa đúng.',401);if(next.length<10)fail('Mật khẩu mới cần ít nhất 10 ký tự.');secret=next;return{ok:true};}
export async function changePin({password,nextPin}){session();if(password!==secret)fail('Mật khẩu chưa đúng.',401);if(!/^\d{6}$/.test(nextPin))fail('PIN cần đúng 6 chữ số.');pinCode=nextPin;return{ok:true};}
