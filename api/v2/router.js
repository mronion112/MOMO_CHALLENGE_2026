import { HttpError, checkRequest, readJSON } from '../lib/http.js';
import { cookie, token, hash, setCookie, bankWrite, reject, json } from './common.js';
import { authenticate, auth, throttleSession } from './auth.js';
import { lookup, entries, topup } from './accounts.js';
import { create, issueOtp, confirm, respond, getTransfer } from './transfers.js';
import { directory, inbox } from './sandbox.js';
import { beneficiaries, saveBeneficiary, deleteBeneficiary } from './beneficiaries.js';
import { notifications, readNotifications } from './notifications.js';
import { securityRead, securityWrite } from './security.js';
import { bills } from './bills.js';
import { loanRead, loanWrite } from './loans.js';
import { report } from './reports.js';
import { consoleRead, consoleWrite } from './console.js';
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
  const sessionRoute=path.match(/^\/v2\/me\/sessions\/([a-zA-Z0-9_-]{1,128})$/);
  const consoleAccount=path.match(/^\/v2\/console\/accounts\/([a-zA-Z0-9_-]{1,128})\/(freeze|unfreeze|unrestrict)$/);
  const consoleEntry=path.match(/^\/v2\/console\/watchlist\/([a-zA-Z0-9_-]{1,128})$/);
  const securityGet=method==='GET' && ['/v2/me/sessions','/v2/me/limits'].includes(path);
  const securityPost=method==='POST' && ['/v2/me/lock','/v2/me/unlock'].includes(path);
  const consoleGet=method==='GET' && ['/v2/console/summary','/v2/console/events','/v2/console/watchlist'].includes(path);
  const consolePost=method==='POST' && (consoleAccount || path==='/v2/console/watchlist');
  const loanRoute=path.match(/^\/v2\/loans\/([a-zA-Z0-9_-]{1,128})\/repay$/);
  const serviceGet=method==='GET' && ['/v2/bills/billers','/v2/bills/lookup','/v2/loans/offer','/v2/loans'].includes(path);
  const servicePost=method==='POST' && (['/v2/loans','/v2/reports'].includes(path) || loanRoute);
  const known = serviceGet || servicePost || securityGet || securityPost || (method==='DELETE' && sessionRoute) || consoleGet || consolePost || (method==='DELETE' && consoleEntry) || authPublic || authPrivate || (method==='GET' && (['/v2/me','/v2/accounts/lookup','/v2/sandbox/directory','/v2/sandbox/otp-inbox','/v2/beneficiaries','/v2/notifications','/v2/cases'].includes(path) || ledger || (transfer && !transfer[2]) || (caseRoute && !caseRoute[2]))) || (method==='POST' && (['/v2/topups','/v2/transfers','/v2/beneficiaries','/v2/notifications/read'].includes(path) || transfer?.[2] || caseRoute?.[2])) || (['PATCH','DELETE'].includes(method) && beneficiary);
  if (!authPublic) {
    await authenticate(ctx);
    if (ctx.role!=='analyst' && (path.startsWith('/v2/console/') || url.searchParams.getAll('scope').includes('all'))) reject(403,'Tài khoản này không có quyền giám sát.');
    if (ctx.role==='analyst' && /^\/v2\/(transfers|topups|loans|bills|beneficiaries|reports)(?:\/|$)/.test(path)) reject(403,'Tài khoản giám sát không thực hiện giao dịch.');
  }
  if (!known) reject(404,'Không tìm thấy đường dẫn.');
  ctx.body = ['POST','PATCH','DELETE'].includes(method) ? await readJSON(request) : null;

  if (authPublic || authPrivate || path==='/v2/me') return auth(ctx);
  const all = path==='/v2/cases' || caseRoute ? caseScope(ctx) : false;
  const row = caseRoute ? await caseRow(ctx,caseRoute[1],all) : null;
  if (method==='GET') {
    if (serviceGet) return path.startsWith('/v2/bills/')?bills(ctx):loanRead(ctx);
    if (securityGet) return securityRead(ctx);
    if (consoleGet) return consoleRead(ctx);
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
  if (servicePost) return path==='/v2/reports'?report(ctx,write):loanWrite(ctx,write,loanRoute?.[1]);
  if (securityPost || sessionRoute) return securityWrite(ctx,write,sessionRoute?.[1]);
  if (consolePost || consoleEntry) return consoleWrite(ctx,write,consoleAccount?.[1] || consoleEntry?.[1],consoleAccount?.[2]);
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
      // Also redact responses persisted under an idempotency key before phase 2.
      if (ctx.role==='customer' && /^\/v2\/transfers\/[^/]+(?:\/(confirm|respond))?$/.test(ctx.url.pathname) && response.ok) {
        const body=await response.json();
        if (body.risk) body.risk={action:body.risk.action,reason:body.risk.reason ?? body.risk.reasons?.[0]?.text ?? null};
        delete body.assessment;
        response=new Response(JSON.stringify(body),{status:response.status,headers:response.headers});
      }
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
