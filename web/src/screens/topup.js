import * as api from '../api.js';
import {page,input,action,el} from './shared.js';
import {money} from '../format.js';
export async function topup(){const root=page('Nạp thử'),account=(await api.me()).accounts[0];const balance=el('p','',`Số dư: ${money(account.balance)}`);root.append(balance);const amount=input(root,'topup-amount','Số tiền nạp thử','number');action(root,'Nạp tiền mô phỏng',async()=>{const value=Number(amount.input.value);if(!Number.isSafeInteger(value)||value<=0){amount.setError('Nhập số tiền nguyên dương.');return;}const data=await api.topup({accountId:account.id,amount:value});balance.textContent=`Đã nạp thử. Số dư: ${money(data.balance)}`;amount.input.value='';});return root;}
