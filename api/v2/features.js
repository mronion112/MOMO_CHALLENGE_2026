import { featuresInput } from '../lib/evaluate.js';
import { fields, reject } from './common.js';

// V2 extension only: the v1 validator and its behavior remain unchanged.
export function bankFeatures(value) {
  if (!value || !Object.hasOwn(value,'passive')) return featuresInput(value);
  const {passive,...legacy}=value;
  const normalized=featuresInput(legacy);
  const limits={payeeEntryMs:600000,payeePauseCount:100,payeePasted:1,amountEntryMs:600000};
  fields(passive,Object.keys(limits));
  for (const [key,max] of Object.entries(limits)) {
    const n=passive[key];
    if (typeof n!=='number' || !Number.isFinite(n) || n<0 || n>max || (key==='payeePasted' && n!==0 && n!==1)) reject(400,'Chỉ số nền không đúng kiểu hoặc ngoài giới hạn.');
  }
  return {...normalized,passive:structuredClone(passive)};
}
