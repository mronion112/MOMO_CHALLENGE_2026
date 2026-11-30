import { HttpError, checkRequest, readJSON } from '../lib/http.js';
import { cookie, token, hash, setCookie, bankWrite, reject, json } from './common.js';
import { authenticate, auth, throttleSession } from './auth.js';
import { lookup, entries, topup } from './accounts.js';
import { create, issueOtp, confirm, respond, getTransfer } from './transfers.js';
import { directory, inbox } from './sandbox.js';
import { beneficiaries, saveBeneficiary, deleteBeneficiary } from './beneficiaries.js';
import { notifications, readNotifications } from './notifications.js';
import { caseScope, caseRow, cases, caseDetail, compareCase, reviewCase } from './cases.js';

async function handle(ctx) {
  const {request,url} = ctx, path = url.pathname, method = request.method;
  await throttleSession(ctx);
  checkRequest(request,url);
  const authPublic = method==='POST' && ['/v2/auth/register','/v2/auth/guest','/v2/auth/login'].includes(path);
  const authPrivate = method==='POST' && ['/v2/auth/logout','/v2/auth/logout-all','/v2/me/password','/v2/me/pin'].includes(path);
  const transfer = path.match(/^\/v2\/transfers\/([a-zA-Z0-9_-]{1,128})(?:\/(otp|confirm|respond))?$/);
  const ledger = path.match(/^\/v2\/accounts\/([a-zA-Z0-9_-]{1,128})\/entries$/);
  const beneficiary = path.match(/^\/v2\/beneficiaries\/([a-zA-Z0-9_-]{1,128})$/);
  const caseRoute = path.match(/^\/v2\/cases\/([a-zA-Z0-9_-]{1,128})(?:\/(compare|review))?$/);
  const known = authPublic || authPrivate || (method==='GET' && (['/v2/me','/v2/accounts/lookup','/v2/sandbox/directory','/v2/sandbox/otp-inbox','/v2/beneficiaries','/v2/notifications','/v2/cases'].includes(path) || ledger || (transfer && !transfer[2]) || (caseRoute && !caseRoute[2]))) || (method==='POST' && (['/v2/topups','/v2/transfers','/v2/beneficiaries','/v2/notifications/read'].includes(path) || transfer?.[2] || caseRoute?.[2])) || (['PATCH','DELETE'].includes(method) && beneficiary);
  if (!known) reject(404,'Không tìm thấy đường dẫn.');
  ctx.body = ['POST','PATCH','DELETE'].includes(method) ? await readJSON(request) : null;
  if (!authPublic) await authenticate(ctx);
  if (authPublic || authPrivate || path==='/v2/me') return auth(ctx);
  const all = path==='/v2/cases' || caseRoute ? caseScope(ctx) : false;
  const row = caseRoute ? await caseRow(ctx,caseRoute[1],all) : null;
  if (method==='GET') {
    if (path==='/v2/beneficiaries') return beneficiaries(ctx);
    if (path==='/v2/notifications') return notifications(ctx);
    if (path==='/v2/cases') return cases(ctx,all);
    if (caseRoute) return caseDetail(ctx,row,all);
    if (path==='/v2/accounts/lookup') return lookup(ctx);
    if (ledger) return entries(ctx,ledger[1]);
    if (transfer) return getTransfer(ctx,transfer[1]);
    if (path==='/v2/sandbox/directory') return directory(ctx);
    if (path==='/v2/sandbox/otp-inbox') return inbox(ctx);
  }
  const write = await bankWrite(ctx), replay = write.replay(await write.lookup().first());
  if (replay) return replay;
  if (caseRoute) return {compare:compareCase,review:reviewCase}[caseRoute[2]](ctx,write,row);
  if (path==='/v2/beneficiaries' || (beneficiary && method==='PATCH')) return saveBeneficiary(ctx,write,beneficiary?.[1]);
  if (beneficiary) return deleteBeneficiary(ctx,write,beneficiary[1]);
  if (path==='/v2/notifications/read') return readNotifications(ctx,write);
  if (path==='/v2/topups') return topup(ctx,write);
  if (path==='/v2/transfers') return create(ctx,write);
  return {otp:issueOtp,confirm,respond}[transfer[2]](ctx,write,transfer[1]);
}
export default {
  async fetch(request, env) {
    let response, device = cookie(request,'nhip_an_device'), issueDevice = !device;
    device ||= token();
    try {
      const ctx = {request,url:new URL(request.url),env,db:env.DB,now:Date.now(),clientHash:await hash(device)};
      response = await handle(ctx);
    } catch (error) {
      response = json({error:error instanceof HttpError ? error.message : 'Không thể lưu hoặc đọc dữ liệu, vui lòng thử lại cùng khóa.', ...(error instanceof HttpError ? error.details : {})},error instanceof HttpError ? error.status : 500);
    }
    if (issueDevice) response.headers.append('Set-Cookie',setCookie(request,'nhip_an_device',device,31536000));
    if (response.status===423) {
      const body = await response.clone().json();
      response.headers.set('Retry-After',String(Math.max(1,Math.ceil(((body.lockedUntil ?? body.restrictedUntil ?? Date.now()+900000)-Date.now())/1000))));
    }
    return response;
  }
};
