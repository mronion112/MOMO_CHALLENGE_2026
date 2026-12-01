// Cách tích lũy và giới hạn giống v1; không nghe hoặc ghi phím.
let metrics=null, screen=null, auxiliary=false, busy=false, away=false, pageAway=false;
let lastTick=0, measuredMode=null, legacyMode=null, phaseAnchor=null, amountStarted=false;
export const enabled=()=>localStorage.getItem('bank-measure-consent')!=='no';
export function setEnabled(value){localStorage.setItem('bank-measure-consent',value?'yes':'no');reset();}
function currentPhase(){
 if(!metrics||!enabled()||busy||auxiliary||pageAway||!navigator.onLine||document.activeElement?.closest('.consent-box')||away||!document.hasFocus()||document.visibilityState!=='visible')return null;
 return screen==='review'?'review':screen==='amount'&&amountStarted?'amount':null;
}
function tick(){const now=performance.now();if(metrics){const delta=Math.max(0,now-lastTick);if(legacyMode)metrics[legacyMode]+=delta;if(measuredMode)metrics.phase[`${measuredMode}VisibleMs`]+=delta;}lastTick=now;const next=currentPhase();if(next!==measuredMode){measuredMode=next;phaseAnchor=next?now:null;}legacyMode=metrics&&screen==='review'&&!auxiliary?(document.visibilityState==='hidden'?'hiddenMs':'reviewVisibleMs'):null;}
export function meaningful(){tick();if(!measuredMode)return;const now=performance.now(),gap=phaseAnchor===null?null:now-phaseAnchor;if(gap!==null&&gap>=5000&&gap<=60000)metrics.phase[`${measuredMode}PauseCount`]++;phaseAnchor=now;}
let passive={};
export function passiveInput(kind){
 if(!enabled())return;const now=performance.now();const row=passive[kind] ||= {first:now,last:now,pauses:0,pasted:0};row.first??=now;const gap=row.last===null?0:now-row.last;if(gap>=1500&&gap<=10000)row.pauses=Math.min(100,row.pauses+1);row.last=now;
}
export function passivePaste(){if(!enabled())return;const row=passive.payee ||= {first:null,last:null,pauses:0,pasted:0};row.pasted=1;}
export function clearPayee(){delete passive.payee;}
export function reset(){passive={};metrics=enabled()?{reviewVisibleMs:0,editReturns:0,hiddenCount:0,hiddenMs:0,phase:{amountVisibleMs:0,amountPauseCount:0,reviewVisibleMs:0,reviewPauseCount:0}}:null;amountStarted=false;measuredMode=null;legacyMode=null;phaseAnchor=null;lastTick=performance.now();tick();}
export function setPhase(value){meaningful();tick();screen=value;tick();}
export function startAmount(){tick();amountStarted=true;tick();}
export function setAuxiliary(value){tick();auxiliary=value;tick();}
export function setBusy(value){tick();busy=value;tick();}
export function editReturn(){tick();if(metrics)metrics.editReturns++;}
export function features(){tick();if(!metrics||!enabled())return null;const result=Object.fromEntries(['reviewVisibleMs','editReturns','hiddenCount','hiddenMs'].map(k=>[k,Math.min(Number.MAX_SAFE_INTEGER,Math.floor(metrics[k]))]));const phase=Object.fromEntries(Object.entries(metrics.phase).map(([k,v])=>[k,Math.floor(v)]));if(Object.entries(phase).every(([k,v])=>Number.isSafeInteger(v)&&v>=0&&v<=(k.endsWith('Ms')?86400000:17280)))result.phase=phase;result.passive={payeeEntryMs:Math.min(600000,Math.floor((passive.payee?.last??0)-(passive.payee?.first??0))),payeePauseCount:passive.payee?.pauses??0,payeePasted:passive.payee?.pasted??0,amountEntryMs:Math.min(600000,Math.floor((passive.amount?.last??0)-(passive.amount?.first??0)))};return result;}
if(typeof window!=='undefined'){
 document.addEventListener('visibilitychange',()=>{tick();if(metrics&&screen==='review'&&!auxiliary&&document.visibilityState==='hidden')metrics.hiddenCount++;});
 for(const [name,value] of [['blur',true],['focus',false]])window.addEventListener(name,()=>{tick();away=value;tick();});
 for(const [name,value] of [['pagehide',true],['pageshow',false]])window.addEventListener(name,()=>{tick();pageAway=value;tick();});
 for(const name of ['online','offline'])window.addEventListener(name,tick);
 document.addEventListener('focusin',tick);
 document.addEventListener('focusout',()=>{tick();queueMicrotask(tick);});
 setInterval(tick,500);reset();
}
