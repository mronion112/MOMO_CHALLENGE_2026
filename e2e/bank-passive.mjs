import assert from 'node:assert/strict';
import {parsePaymentCode,paymentCode} from '../web/src/payment-code.js';
const saved={};
for(const key of ['localStorage','document','navigator','performance'])saved[key]=Object.getOwnPropertyDescriptor(globalThis,key);
let now=0;const storage=new Map();
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,value)}});
Object.defineProperty(globalThis,'document',{configurable:true,value:{hasFocus:()=>true,visibilityState:'visible'}});
Object.defineProperty(globalThis,'navigator',{configurable:true,value:{onLine:true}});
Object.defineProperty(globalThis,'performance',{configurable:true,value:{now:()=>now}});
try{
 const t=await import('../web/src/telemetry.js');assert.equal(t.enabled(),true);t.reset();
 const empty={payeeEntryMs:0,payeePauseCount:0,payeePasted:0,amountEntryMs:0};assert.deepEqual(t.features().passive,empty);
 t.passiveInput('payee');now=1499;t.passiveInput('payee');now=2999;t.passiveInput('payee');now=12999;t.passiveInput('payee');now=23000;t.passiveInput('payee');t.passivePaste();
 t.passiveInput('amount');now+=1250;t.passiveInput('amount');assert.deepEqual(t.features().passive,{payeeEntryMs:23000,payeePauseCount:2,payeePasted:1,amountEntryMs:1250});
 t.clearPayee();assert.deepEqual(t.features().passive,{...empty,amountEntryMs:1250});
 for(let i=0;i<110;i++){now+=2000;t.passiveInput('payee');}now+=700000;t.passiveInput('payee');assert.equal(t.features().passive.payeePauseCount,100);assert.equal(t.features().passive.payeeEntryMs,600000);
 t.setEnabled(false);t.passiveInput('payee');t.passivePaste();assert.equal(t.features(),null);assert.equal(t.enabled(),false);t.setEnabled(true);assert.deepEqual(t.features().passive,empty);
 const value={number:'990000000001',amount:125000,note:'Tiền điện & nước'};assert.deepEqual(parsePaymentCode(paymentCode(value)),value);
 for(const text of ['https://pay?acc=990000000001','techinbank://pay?acc=abc','techinbank://pay?acc=990000000001&amount=-1','techinbank://pay?acc=990000000001&amount=1.5','techinbank://pay?acc=990000000001&acc=990000000002'])assert.throws(()=>parsePaymentCode(text));
 console.log('PASS frontend passive: mặc định bật, tắt, khoảng dừng, giới hạn, dán, danh bạ reset; mã nhận tiền round-trip/lỗi.');
}finally{for(const [key,descriptor]of Object.entries(saved)){if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];}}
