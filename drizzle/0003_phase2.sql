-- TechIn Bank phase 2. Existing account identity/cleanup trigger already permits
-- status and user_locked changes; identity and ledger protections remain intact.
ALTER TABLE accounts ADD COLUMN user_locked INTEGER NOT NULL DEFAULT 0 CHECK (typeof(user_locked)='integer' AND user_locked IN (0,1));
--> statement-breakpoint
DROP TRIGGER watchlist_fixture_insert;
--> statement-breakpoint
DROP TRIGGER watchlist_fixture_update;
--> statement-breakpoint
ALTER TABLE watchlist RENAME TO watchlist_phase1;
--> statement-breakpoint
CREATE TABLE watchlist (
  account_id TEXT PRIMARY KEY NOT NULL REFERENCES accounts(id),
  reason TEXT NOT NULL CHECK(length(trim(reason)) BETWEEN 1 AND 500),
  source TEXT NOT NULL CHECK(source IN ('sandbox-fixture','analyst')),
  added_by TEXT REFERENCES users(id),
  CHECK ((source='analyst' AND added_by IS NOT NULL) OR (source='sandbox-fixture' AND added_by IS NULL))
);
--> statement-breakpoint
INSERT INTO watchlist (account_id,reason,source) SELECT account_id,reason,source FROM watchlist_phase1;
--> statement-breakpoint
DROP TABLE watchlist_phase1;
--> statement-breakpoint
CREATE TRIGGER watchlist_fixture_insert BEFORE INSERT ON watchlist
WHEN NEW.source='sandbox-fixture' AND NEW.account_id NOT IN ('acc-sample-relative','acc-sample-school','acc-sample-bills','acc-sample-watch-one','acc-sample-watch-two')
BEGIN SELECT RAISE(ABORT,'WATCHLIST_FIXTURE_ONLY'); END;
--> statement-breakpoint
CREATE TRIGGER watchlist_immutable BEFORE UPDATE ON watchlist
BEGIN SELECT RAISE(ABORT,'IMMUTABLE_WATCHLIST'); END;
--> statement-breakpoint
CREATE TRIGGER watchlist_fixture_no_delete BEFORE DELETE ON watchlist
WHEN OLD.source='sandbox-fixture'
BEGIN SELECT RAISE(ABORT,'WATCHLIST_FIXTURE_ONLY'); END;
--> statement-breakpoint
CREATE TABLE loans (
  id TEXT PRIMARY KEY NOT NULL,
  account_id TEXT NOT NULL REFERENCES accounts(id),
  principal INTEGER NOT NULL CHECK(typeof(principal)='integer' AND principal BETWEEN 1000000 AND 50000000),
  term_months INTEGER NOT NULL CHECK(typeof(term_months)='integer' AND term_months IN (3,6,12)),
  annual_rate_percent INTEGER NOT NULL CHECK(annual_rate_percent=12),
  monthly_payment INTEGER NOT NULL CHECK(typeof(monthly_payment)='integer' AND monthly_payment>0),
  outstanding INTEGER NOT NULL CHECK(typeof(outstanding)='integer' AND outstanding BETWEEN 0 AND 9007199254740991 AND outstanding<=principal+(principal*term_months+99)/100),
  status TEXT NOT NULL CHECK(status IN ('active','closed')),
  disbursed_at INTEGER NOT NULL CHECK(typeof(disbursed_at)='integer' AND disbursed_at BETWEEN 0 AND 9007199254740991),
  CHECK((outstanding=0 AND status='closed') OR (outstanding>0 AND status='active'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX loans_one_active ON loans(account_id) WHERE status='active';
--> statement-breakpoint
CREATE INDEX loans_account_time ON loans(account_id,disbursed_at DESC,id);
--> statement-breakpoint
CREATE TABLE reports (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  account_id TEXT NOT NULL REFERENCES accounts(id),
  category TEXT NOT NULL CHECK(category IN ('impersonation','investment','job','romance','other')),
  note TEXT NOT NULL DEFAULT '' CHECK(length(note)<=1000),
  created_at INTEGER NOT NULL CHECK(typeof(created_at)='integer' AND created_at BETWEEN 0 AND 9007199254740991),
  UNIQUE(user_id,account_id)
);
--> statement-breakpoint
CREATE INDEX reports_account_user ON reports(account_id,user_id);
--> statement-breakpoint
CREATE INDEX reports_user_time ON reports(user_id,created_at);
--> statement-breakpoint
CREATE INDEX audit_events_global_time ON audit_events(created_at DESC,id DESC);
--> statement-breakpoint
CREATE INDEX audit_events_kind_time ON audit_events(kind,created_at);
--> statement-breakpoint
CREATE INDEX bank_transfers_cases ON bank_transfers(created_at DESC,id) WHERE risk_json IS NOT NULL;
--> statement-breakpoint
CREATE INDEX accounts_restrictions ON accounts(restricted_until) WHERE restricted_until IS NOT NULL;
--> statement-breakpoint
CREATE INDEX accounts_status ON accounts(status);
--> statement-breakpoint
-- Loan postings use the existing atomic completion/ledger trigger. The loan link
-- distinguishes disbursement (topup) and repayment (transfer) from daily payments.
ALTER TABLE bank_transfers ADD COLUMN loan_id TEXT REFERENCES loans(id);
--> statement-breakpoint
CREATE INDEX bank_transfers_loan ON bank_transfers(loan_id);
--> statement-breakpoint
CREATE UNIQUE INDEX bank_transfers_one_disbursement ON bank_transfers(loan_id) WHERE loan_id IS NOT NULL AND kind='topup';
--> statement-breakpoint
CREATE TRIGGER loans_immutable BEFORE UPDATE ON loans
WHEN NEW.id IS NOT OLD.id OR NEW.account_id IS NOT OLD.account_id OR NEW.principal IS NOT OLD.principal
  OR NEW.term_months IS NOT OLD.term_months OR NEW.annual_rate_percent IS NOT OLD.annual_rate_percent
  OR NEW.monthly_payment IS NOT OLD.monthly_payment OR NEW.disbursed_at IS NOT OLD.disbursed_at
  OR NEW.outstanding>OLD.outstanding OR OLD.status='closed'
BEGIN SELECT RAISE(ABORT,'IMMUTABLE_LOAN'); END;
--> statement-breakpoint
CREATE TRIGGER loans_no_delete BEFORE DELETE ON loans
BEGIN SELECT RAISE(ABORT,'IMMUTABLE_LOAN'); END;
--> statement-breakpoint
CREATE TRIGGER bank_transfers_loan_posted AFTER UPDATE OF status ON bank_transfers
WHEN NEW.loan_id IS NOT NULL AND NEW.status='completed' AND OLD.status<>'completed'
BEGIN
  SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM loans WHERE id=NEW.loan_id AND status='active'
    AND (NEW.kind='topup' OR outstanding>=NEW.amount)) THEN RAISE(ABORT,'INVALID_LOAN_POSTING') END;
  UPDATE loans SET outstanding=outstanding-NEW.amount,
    status=CASE WHEN outstanding=NEW.amount THEN 'closed' ELSE 'active' END
    WHERE id=NEW.loan_id AND NEW.kind='transfer';
  INSERT INTO audit_events (id,user_id,transfer_id,kind,detail_json,created_at)
    SELECT NEW.id||':loan',a.user_id,NEW.id,CASE WHEN NEW.kind='topup' THEN 'loan.disbursed' ELSE 'loan.repaid' END,
      json_object('loanId',NEW.loan_id,'amount',NEW.amount),NEW.completed_at
    FROM loans l JOIN accounts a ON a.id=l.account_id WHERE l.id=NEW.loan_id;
END;
--> statement-breakpoint
CREATE TRIGGER bank_transfers_loan_immutable BEFORE UPDATE OF loan_id ON bank_transfers
WHEN NEW.loan_id IS NOT OLD.loan_id
BEGIN SELECT RAISE(ABORT,'IMMUTABLE_TRANSFER'); END;
--> statement-breakpoint
DROP TRIGGER bank_transfers_accounts;
--> statement-breakpoint
CREATE TRIGGER bank_transfers_accounts BEFORE INSERT ON bank_transfers
WHEN NOT (
  (NEW.loan_id IS NULL AND EXISTS(SELECT 1 FROM accounts WHERE id=NEW.to_account_id AND kind='payment')
    AND EXISTS(SELECT 1 FROM accounts WHERE id=NEW.from_account_id AND
      ((NEW.kind='transfer' AND kind='payment') OR (NEW.kind='topup' AND id='acc-system-source'))))
  OR (NEW.loan_id IS NOT NULL AND EXISTS(SELECT 1 FROM loans l WHERE l.id=NEW.loan_id AND l.status='active' AND
    ((NEW.kind='topup' AND NEW.from_account_id='acc-system-source' AND NEW.to_account_id=l.account_id AND NEW.amount=l.principal)
    OR (NEW.kind='transfer' AND NEW.from_account_id=l.account_id AND NEW.to_account_id='acc-system-source' AND NEW.amount<=l.outstanding))))
)
BEGIN SELECT RAISE(ABORT,'INVALID_TRANSFER_ACCOUNTS'); END;
--> statement-breakpoint
CREATE TRIGGER bank_transfers_user_lock BEFORE UPDATE OF status ON bank_transfers
WHEN NEW.status='completed' AND OLD.status<>'completed' AND EXISTS(SELECT 1 FROM accounts WHERE id=NEW.from_account_id AND user_locked=1)
BEGIN SELECT RAISE(ABORT,'ACCOUNT_USER_LOCKED'); END;
--> statement-breakpoint
-- Four fictional billers, independently addressable payment accounts.
INSERT INTO users (id,display_name,kind,created_at) VALUES
 ('usr-biller-electric','Điện Sao Mai Hư Cấu','system',1796086800000),
 ('usr-biller-water','Nước Mây Xanh Hư Cấu','system',1796086800000),
 ('usr-biller-internet','Mạng Đom Đóm Hư Cấu','system',1796086800000),
 ('usr-biller-tuition','Trường Bình Minh Hư Cấu','system',1796086800000);
--> statement-breakpoint
INSERT INTO accounts (id,user_id,number,name,created_at) VALUES
 ('acc-biller-electric','usr-biller-electric','880000000062','Điện Sao Mai Hư Cấu',1796086800000),
 ('acc-biller-water','usr-biller-water','880000000070','Nước Mây Xanh Hư Cấu',1796086800000),
 ('acc-biller-internet','usr-biller-internet','880000000088','Mạng Đom Đóm Hư Cấu',1796086800000),
 ('acc-biller-tuition','usr-biller-tuition','880000000096','Trường Bình Minh Hư Cấu',1796086800000);
