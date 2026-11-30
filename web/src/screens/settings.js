import * as api from '../api.js';
import * as telemetry from '../telemetry.js';
import {page,input,action,el,link} from './shared.js';
import {navigate} from '../router.js';
export async function settings(){
 const root=page('Cài đặt');const consent=el('section','card stack consent-box');const label=el('label','check-row','Bật đo thao tác');const check=el('input');check.type='checkbox';check.checked=telemetry.enabled();label.prepend(check);consent.append(label,el('p','','Chỉ đo thời gian xem lại, quay lại sửa, số lần và thời gian trang bị ẩn; thời gian và lần dừng ở bước số tiền/xem lại. Không ghi phím hay nội dung nhập. Mặc định tắt, có thể tắt bất kỳ lúc nào.'));check.addEventListener('change',()=>telemetry.setEnabled(check.checked));root.append(consent);
 const session=await api.me();
 if(session.user.kind==='guest'){const guest=el('section','card stack');guest.append(el('p','','Tài khoản dùng thử không thể đổi mật khẩu hoặc PIN. Hãy tạo tài khoản để tự đặt thông tin đăng nhập.'),link('Tạo tài khoản','register'));root.append(guest);}else{
 const password=el('section','card stack');password.append(el('h2','','Đổi mật khẩu'));const current=input(password,'current-password','Mật khẩu hiện tại','password'),next=input(password,'next-password','Mật khẩu mới','password');action(password,'Lưu mật khẩu',async()=>{await api.changePassword({current:current.input.value,next:next.input.value});current.input.value='';next.input.value='';password.append(el('p','notice','Đã đổi mật khẩu.'));});root.append(password);
 const pin=el('section','card stack');pin.append(el('h2','','Đổi PIN'));const secret=input(pin,'pin-password','Mật khẩu xác nhận','password'),newPin=input(pin,'next-pin','PIN mới 6 số','password');newPin.input.inputMode='numeric';newPin.input.maxLength=6;action(pin,'Lưu PIN',async()=>{await api.changePin({password:secret.input.value,nextPin:newPin.input.value});secret.input.value='';newPin.input.value='';pin.append(el('p','notice','Đã đổi PIN.'));});root.append(pin);
 }
 root.append(link('Bàn chuyên viên','analyst','secondary'));
 action(root,'Đăng xuất',async()=>{await api.logout();navigate('welcome');},'secondary');action(root,'Đăng xuất mọi thiết bị',async()=>{await api.logoutAll();navigate('welcome');},'secondary');return root;
}