import { q, DAY } from './common.js';

// All statements execute in the session-creation batch. The private marker exists
// only during this transaction, so cleanup exceptions never weaken normal writes.
export function cleanup({db,now}) {
  const guests = "SELECT id FROM users WHERE kind='guest' AND expires_at<=(SELECT now FROM bank_cleanup WHERE id=1)";
  const accounts = `SELECT id FROM accounts WHERE user_id IN (${guests})`;
  const disposable = `SELECT t.id FROM bank_transfers t WHERE t.status<>'completed'
    AND t.from_account_id IN (${accounts})
    AND NOT EXISTS(SELECT 1 FROM audit_events e WHERE e.transfer_id=t.id)
    AND NOT EXISTS(SELECT 1 FROM notifications n WHERE n.transfer_id=t.id)`;
  return [
    q(db,'INSERT INTO bank_cleanup (id,now) VALUES (1,?)',[now]),
    q(db,'DELETE FROM sessions WHERE expires_at<=? OR last_seen_at<=? OR created_at<=?',[now,now-900000,now-43200000]),
    q(db,`DELETE FROM sessions WHERE user_id IN (${guests})`),
    q(db,`DELETE FROM otp_challenges WHERE expires_at<=? OR transfer_id IN (SELECT id FROM bank_transfers WHERE from_account_id IN (${accounts}) OR to_account_id IN (${accounts}))`,[now]),
    q(db,`DELETE FROM bank_idempotency WHERE created_at<? OR scope_id IN (${guests})`,[now-DAY]),
    q(db,'DELETE FROM auth_throttle WHERE window_start<? AND (locked_until IS NULL OR locked_until<=?)',[now-DAY,now]),
    q(db,`DELETE FROM beneficiaries WHERE user_id IN (${guests}) OR account_id IN (${accounts})`),
    q(db,`DELETE FROM notifications WHERE user_id IN (${guests})`),
    q(db,`DELETE FROM audit_events WHERE user_id IN (${guests})`),
    q(db,`DELETE FROM bank_transfers WHERE id IN (${disposable})`),
    q(db,`DELETE FROM accounts WHERE user_id IN (${guests}) AND NOT EXISTS(SELECT 1 FROM bank_transfers t WHERE t.from_account_id=accounts.id OR t.to_account_id=accounts.id)`),
    // Retain both immutable ledger legs and counterpart history. Each archived
    // account gets a non-login system owner; the original guest is really deleted.
    q(db,`INSERT INTO users (id,display_name,kind,created_at) SELECT 'archive:'||id,'Khách đã hết hạn','system',? FROM accounts WHERE user_id IN (${guests})`,[now]),
    q(db,`UPDATE accounts SET user_id='archive:'||id,name='Khách đã hết hạn',status='frozen' WHERE user_id IN (${guests})`),
    q(db,`DELETE FROM users WHERE id IN (${guests})`),
    q(db,'DELETE FROM bank_cleanup WHERE id=1'),
  ];
}
