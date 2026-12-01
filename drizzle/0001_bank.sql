-- TechIn Bank v2. Tiền mô phỏng VND và thời điểm epoch ms là INTEGER an toàn.
-- Độc lập với toàn bộ bảng/trigger v1.
CREATE TABLE users (
  id TEXT PRIMARY KEY NOT NULL,
  username TEXT COLLATE NOCASE UNIQUE CHECK (username IS NULL OR (length(username) BETWEEN 3 AND 20 AND username NOT GLOB '*[^a-zA-Z0-9_]*')),
  display_name TEXT NOT NULL CHECK (length(trim(display_name)) BETWEEN 2 AND 40),
  kind TEXT NOT NULL CHECK (kind IN ('member', 'guest', 'system')),
  password_hash TEXT CHECK (password_hash IS NULL OR substr(password_hash, 1, 1) = '$'),
  pin_hash TEXT CHECK (pin_hash IS NULL OR substr(pin_hash, 1, 1) = '$'),
  pin_fails INTEGER NOT NULL DEFAULT 0 CHECK (typeof(pin_fails) = 'integer' AND pin_fails BETWEEN 0 AND 5),
  pin_locked_until INTEGER CHECK (pin_locked_until IS NULL OR (typeof(pin_locked_until) = 'integer' AND pin_locked_until BETWEEN 0 AND 9007199254740991)),
  created_at INTEGER NOT NULL CHECK (typeof(created_at) = 'integer' AND created_at BETWEEN 0 AND 9007199254740991),
  expires_at INTEGER CHECK (expires_at IS NULL OR (typeof(expires_at) = 'integer' AND expires_at BETWEEN 0 AND 9007199254740991)),
  CHECK (
    (kind = 'member' AND username IS NOT NULL AND password_hash IS NOT NULL AND pin_hash IS NOT NULL AND expires_at IS NULL) OR
    (kind = 'guest' AND username IS NULL AND password_hash IS NULL AND pin_hash IS NOT NULL AND expires_at IS NOT NULL AND expires_at = created_at + 86400000) OR
    (kind = 'system' AND username IS NULL AND password_hash IS NULL AND pin_hash IS NULL AND expires_at IS NULL)
  )
);
--> statement-breakpoint
CREATE INDEX users_expiry ON users (expires_at) WHERE expires_at IS NOT NULL;
--> statement-breakpoint
CREATE TABLE sessions (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE CHECK (length(token_hash) = 64 AND token_hash NOT GLOB '*[^0-9a-f]*'),
  created_at INTEGER NOT NULL CHECK (typeof(created_at) = 'integer' AND created_at BETWEEN 0 AND 9007199254740991),
  last_seen_at INTEGER NOT NULL CHECK (typeof(last_seen_at) = 'integer' AND last_seen_at BETWEEN 0 AND 9007199254740991),
  expires_at INTEGER NOT NULL CHECK (typeof(expires_at) = 'integer' AND expires_at BETWEEN 0 AND 9007199254740991),
  CHECK (last_seen_at >= created_at AND expires_at > last_seen_at AND expires_at <= created_at + 43200000)
);
--> statement-breakpoint
CREATE INDEX sessions_user ON sessions (user_id);
--> statement-breakpoint
CREATE INDEX sessions_expiry ON sessions (expires_at);
--> statement-breakpoint
CREATE TABLE auth_throttle (
  key TEXT PRIMARY KEY NOT NULL CHECK (length(key) = 64 AND key NOT GLOB '*[^0-9a-f]*'),
  fails INTEGER NOT NULL DEFAULT 0 CHECK (typeof(fails) = 'integer' AND fails BETWEEN 0 AND 9007199254740991),
  window_start INTEGER NOT NULL CHECK (typeof(window_start) = 'integer' AND window_start BETWEEN 0 AND 9007199254740991),
  locked_until INTEGER CHECK (locked_until IS NULL OR (typeof(locked_until) = 'integer' AND locked_until BETWEEN 0 AND 9007199254740991)),
  CHECK (locked_until IS NULL OR locked_until >= window_start)
);
--> statement-breakpoint
CREATE INDEX auth_throttle_window ON auth_throttle (window_start);
--> statement-breakpoint
CREATE TABLE accounts (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id),
  number TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 2 AND 80),
  kind TEXT NOT NULL DEFAULT 'payment' CHECK (kind IN ('payment', 'system')),
  balance INTEGER NOT NULL DEFAULT 0 CHECK (typeof(balance) = 'integer' AND balance BETWEEN -9007199254740991 AND 9007199254740991),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'frozen')),
  restricted_until INTEGER CHECK (restricted_until IS NULL OR (typeof(restricted_until) = 'integer' AND restricted_until BETWEEN 0 AND 9007199254740991)),
  created_at INTEGER NOT NULL CHECK (typeof(created_at) = 'integer' AND created_at BETWEEN 0 AND 9007199254740991),
  CHECK ((kind = 'system' AND number = 'NGUON-NAP-THU') OR
    (kind = 'payment' AND length(number) = 12 AND number NOT GLOB '*[^0-9]*' AND balance >= 0))
);
--> statement-breakpoint
CREATE UNIQUE INDEX accounts_one_payment_per_user ON accounts (user_id) WHERE kind = 'payment';
--> statement-breakpoint
CREATE INDEX accounts_user ON accounts (user_id, created_at, id);
--> statement-breakpoint
CREATE TABLE bank_transfers (
  id TEXT PRIMARY KEY NOT NULL,
  from_account_id TEXT NOT NULL REFERENCES accounts(id),
  to_account_id TEXT NOT NULL REFERENCES accounts(id),
  amount INTEGER NOT NULL CHECK (typeof(amount) = 'integer' AND amount BETWEEN 1 AND 9007199254740991),
  note TEXT NOT NULL DEFAULT '' CHECK (length(note) <= 200),
  kind TEXT NOT NULL DEFAULT 'transfer' CHECK (kind IN ('transfer', 'topup')),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'verify', 'completed', 'held', 'cancelled')),
  context_json TEXT,
  features_json TEXT,
  assessment_json TEXT,
  risk_json TEXT CHECK (risk_json IS NULL OR json_valid(risk_json)),
  final_choice TEXT CHECK (final_choice IN ('cancel', 'hold', 'verified')),
  sender_answer TEXT CHECK (sender_answer IN ('yes', 'unsure', 'no')),
  review TEXT CHECK (review IN ('checked', 'follow_up', 'false_alarm')),
  review_note TEXT CHECK (review_note IS NULL OR length(review_note) <= 1000),
  pin_verified_at INTEGER CHECK (pin_verified_at IS NULL OR (typeof(pin_verified_at) = 'integer' AND pin_verified_at BETWEEN 0 AND 9007199254740991)),
  otp_required INTEGER NOT NULL DEFAULT 0 CHECK (typeof(otp_required) = 'integer' AND otp_required IN (0, 1)),
  created_at INTEGER NOT NULL CHECK (typeof(created_at) = 'integer' AND created_at BETWEEN 0 AND 9007199254740991),
  completed_at INTEGER CHECK (completed_at IS NULL OR (typeof(completed_at) = 'integer' AND completed_at BETWEEN 0 AND 9007199254740991)),
  CHECK (from_account_id <> to_account_id),
  CHECK (
    (context_json IS NULL AND features_json IS NULL AND assessment_json IS NULL) OR
    (context_json IS NOT NULL AND features_json IS NOT NULL AND assessment_json IS NOT NULL
      AND json_valid(context_json) AND json_valid(features_json) AND json_valid(assessment_json))
  ),
  CHECK (kind = 'topup' OR status NOT IN ('verify', 'completed') OR (assessment_json IS NOT NULL AND pin_verified_at IS NOT NULL)),
  CHECK (status <> 'draft' OR assessment_json IS NULL),
  CHECK (pin_verified_at IS NULL OR pin_verified_at >= created_at),
  CHECK (completed_at IS NULL OR (status = 'completed' AND completed_at >= created_at)),
  CHECK (final_choice IS NULL OR
    (final_choice = 'cancel' AND status = 'cancelled') OR
    (final_choice = 'hold' AND status = 'held') OR
    (final_choice = 'verified' AND status = 'completed')),
  CHECK (sender_answer IS NULL OR final_choice IS NOT NULL),
  CHECK (review_note IS NULL OR review IS NOT NULL),
  CHECK (kind <> 'topup' OR (status IN ('draft', 'completed') AND context_json IS NULL
    AND features_json IS NULL AND assessment_json IS NULL AND final_choice IS NULL
    AND sender_answer IS NULL AND pin_verified_at IS NULL AND otp_required = 0))
);
--> statement-breakpoint
CREATE INDEX bank_transfers_sender ON bank_transfers (from_account_id, created_at DESC, id ASC);
--> statement-breakpoint
CREATE INDEX bank_transfers_recipient ON bank_transfers (to_account_id, created_at DESC, id ASC);
--> statement-breakpoint
CREATE INDEX bank_transfers_payee_history ON bank_transfers (from_account_id, to_account_id, status);
--> statement-breakpoint
CREATE INDEX bank_transfers_daily ON bank_transfers (from_account_id, kind, status, completed_at);
--> statement-breakpoint
CREATE INDEX bank_transfers_topups_daily ON bank_transfers (to_account_id, kind, status, completed_at);
--> statement-breakpoint
CREATE TABLE ledger_entries (
  id TEXT PRIMARY KEY NOT NULL,
  transfer_id TEXT NOT NULL REFERENCES bank_transfers(id),
  account_id TEXT NOT NULL REFERENCES accounts(id),
  direction TEXT NOT NULL CHECK (direction IN ('debit', 'credit')),
  amount INTEGER NOT NULL CHECK (typeof(amount) = 'integer' AND amount BETWEEN 1 AND 9007199254740991),
  balance_after INTEGER NOT NULL CHECK (typeof(balance_after) = 'integer' AND balance_after BETWEEN -9007199254740991 AND 9007199254740991),
  created_at INTEGER NOT NULL CHECK (typeof(created_at) = 'integer' AND created_at BETWEEN 0 AND 9007199254740991),
  UNIQUE (transfer_id, account_id, direction),
  UNIQUE (transfer_id, direction)
);
--> statement-breakpoint
CREATE INDEX ledger_entries_statement ON ledger_entries (account_id, created_at DESC, id ASC);
--> statement-breakpoint
CREATE TABLE otp_challenges (
  transfer_id TEXT PRIMARY KEY NOT NULL REFERENCES bank_transfers(id),
  code_hash TEXT NOT NULL CHECK (length(code_hash) = 64 AND code_hash NOT GLOB '*[^0-9a-f]*'),
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (typeof(attempts) = 'integer' AND attempts BETWEEN 0 AND 3),
  expires_at INTEGER NOT NULL CHECK (typeof(expires_at) = 'integer' AND expires_at BETWEEN 120000 AND 9007199254740991),
  consumed_at INTEGER CHECK (consumed_at IS NULL OR (typeof(consumed_at) = 'integer' AND consumed_at BETWEEN 0 AND 9007199254740991)),
  CHECK (consumed_at IS NULL OR (consumed_at >= expires_at - 120000 AND consumed_at < expires_at))
);
--> statement-breakpoint
CREATE INDEX otp_challenges_expiry ON otp_challenges (expires_at);
--> statement-breakpoint
CREATE TABLE beneficiaries (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  account_id TEXT NOT NULL REFERENCES accounts(id),
  nickname TEXT NOT NULL CHECK (length(trim(nickname)) BETWEEN 1 AND 40),
  created_at INTEGER NOT NULL CHECK (typeof(created_at) = 'integer' AND created_at BETWEEN 0 AND 9007199254740991),
  UNIQUE (user_id, account_id)
);
--> statement-breakpoint
CREATE INDEX beneficiaries_account ON beneficiaries (account_id);
--> statement-breakpoint
CREATE TABLE notifications (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (length(kind) BETWEEN 1 AND 64),
  title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 120),
  body TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 1000),
  transfer_id TEXT REFERENCES bank_transfers(id),
  created_at INTEGER NOT NULL CHECK (typeof(created_at) = 'integer' AND created_at BETWEEN 0 AND 9007199254740991),
  read_at INTEGER CHECK (read_at IS NULL OR (typeof(read_at) = 'integer' AND read_at BETWEEN 0 AND 9007199254740991)),
  CHECK (read_at IS NULL OR read_at >= created_at)
);
--> statement-breakpoint
CREATE INDEX notifications_user_time ON notifications (user_id, created_at DESC, id ASC);
--> statement-breakpoint
CREATE INDEX notifications_unread ON notifications (user_id, created_at DESC) WHERE read_at IS NULL;
--> statement-breakpoint
CREATE INDEX notifications_transfer ON notifications (transfer_id);
--> statement-breakpoint
CREATE TABLE audit_events (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id),
  transfer_id TEXT REFERENCES bank_transfers(id),
  kind TEXT NOT NULL CHECK (length(kind) BETWEEN 1 AND 64),
  detail_json TEXT NOT NULL CHECK (json_valid(detail_json) AND json_type(detail_json) = 'object'),
  created_at INTEGER NOT NULL CHECK (typeof(created_at) = 'integer' AND created_at BETWEEN 0 AND 9007199254740991)
);
--> statement-breakpoint
CREATE INDEX audit_events_user_time ON audit_events (user_id, created_at, id);
--> statement-breakpoint
CREATE INDEX audit_events_timeline ON audit_events (transfer_id, created_at, id);
--> statement-breakpoint
CREATE TABLE watchlist (
  account_id TEXT PRIMARY KEY NOT NULL REFERENCES accounts(id),
  reason TEXT NOT NULL CHECK (length(trim(reason)) BETWEEN 1 AND 500),
  source TEXT NOT NULL CHECK (source = 'sandbox-fixture')
);
--> statement-breakpoint
CREATE TABLE bank_idempotency (
  scope_id TEXT NOT NULL REFERENCES users(id),
  method TEXT NOT NULL CHECK (method IN ('POST', 'PATCH', 'DELETE')),
  path TEXT NOT NULL CHECK (substr(path, 1, 4) = '/v2/'),
  request_key TEXT NOT NULL CHECK (length(request_key) BETWEEN 1 AND 128 AND request_key NOT GLOB '*[^ -~]*'),
  request_body TEXT NOT NULL CHECK (json_valid(request_body)),
  owner TEXT NOT NULL,
  http_status INTEGER,
  response TEXT,
  created_at INTEGER NOT NULL CHECK (typeof(created_at) = 'integer' AND created_at BETWEEN 0 AND 9007199254740991),
  PRIMARY KEY (scope_id, method, path, request_key),
  CHECK ((http_status IS NULL AND response IS NULL) OR
    (http_status IS NOT NULL AND typeof(http_status) = 'integer' AND http_status BETWEEN 200 AND 599
      AND response IS NOT NULL AND json_valid(response)))
);
--> statement-breakpoint
CREATE INDEX bank_idempotency_created ON bank_idempotency (created_at);
--> statement-breakpoint
CREATE TRIGGER accounts_immutable BEFORE UPDATE ON accounts
-- balance, status, name and restricted_until may change; identity may not.
WHEN NEW.id IS NOT OLD.id OR NEW.user_id IS NOT OLD.user_id OR NEW.number IS NOT OLD.number
  OR NEW.kind IS NOT OLD.kind OR NEW.created_at IS NOT OLD.created_at
BEGIN SELECT RAISE(ABORT, 'IMMUTABLE_ACCOUNT'); END;
--> statement-breakpoint
CREATE TRIGGER bank_transfers_start_draft BEFORE INSERT ON bank_transfers
WHEN NEW.status <> 'draft' OR NEW.assessment_json IS NOT NULL OR NEW.risk_json IS NOT NULL OR NEW.final_choice IS NOT NULL
  OR NEW.sender_answer IS NOT NULL OR NEW.pin_verified_at IS NOT NULL OR NEW.completed_at IS NOT NULL
BEGIN SELECT RAISE(ABORT, 'INVALID_INITIAL_STATE'); END;
--> statement-breakpoint
CREATE TRIGGER bank_transfers_accounts BEFORE INSERT ON bank_transfers
WHEN NOT EXISTS (SELECT 1 FROM accounts WHERE id = NEW.to_account_id AND kind = 'payment')
  OR NOT EXISTS (SELECT 1 FROM accounts WHERE id = NEW.from_account_id AND
    ((NEW.kind = 'transfer' AND kind = 'payment') OR
      (NEW.kind = 'topup' AND kind = 'system' AND number = 'NGUON-NAP-THU')))
BEGIN SELECT RAISE(ABORT, 'INVALID_TRANSFER_ACCOUNTS'); END;
--> statement-breakpoint
CREATE TRIGGER bank_transfers_immutable BEFORE UPDATE ON bank_transfers
WHEN NEW.id IS NOT OLD.id OR NEW.from_account_id IS NOT OLD.from_account_id
  OR NEW.to_account_id IS NOT OLD.to_account_id OR NEW.amount IS NOT OLD.amount
  OR NEW.note IS NOT OLD.note OR NEW.kind IS NOT OLD.kind OR NEW.created_at IS NOT OLD.created_at
  OR (NEW.otp_required IS NOT OLD.otp_required AND NOT (OLD.status = 'draft' AND NEW.status = 'draft' AND OLD.otp_required = 0 AND NEW.otp_required = 1))
  OR (NEW.risk_json IS NOT OLD.risk_json AND NOT (OLD.status = 'draft' AND NEW.status <> 'draft' AND OLD.risk_json IS NULL AND NEW.risk_json IS NOT NULL))
  OR (OLD.assessment_json IS NOT NULL AND (NEW.context_json IS NOT OLD.context_json
    OR NEW.features_json IS NOT OLD.features_json OR NEW.assessment_json IS NOT OLD.assessment_json))
  OR (OLD.final_choice IS NOT NULL AND NEW.final_choice IS NOT OLD.final_choice)
  OR (OLD.sender_answer IS NOT NULL AND NEW.sender_answer IS NOT OLD.sender_answer)
  OR (OLD.pin_verified_at IS NOT NULL AND NEW.pin_verified_at IS NOT OLD.pin_verified_at)
  OR (OLD.completed_at IS NOT NULL AND NEW.completed_at IS NOT OLD.completed_at)
  OR (OLD.status IN ('completed', 'held', 'cancelled') AND (
    NEW.context_json IS NOT OLD.context_json OR NEW.features_json IS NOT OLD.features_json
    OR NEW.assessment_json IS NOT OLD.assessment_json OR NEW.final_choice IS NOT OLD.final_choice
    OR NEW.sender_answer IS NOT OLD.sender_answer OR NEW.pin_verified_at IS NOT OLD.pin_verified_at))
BEGIN SELECT RAISE(ABORT, 'IMMUTABLE_TRANSFER'); END;
--> statement-breakpoint
CREATE TRIGGER bank_transfers_state_transition BEFORE UPDATE OF status ON bank_transfers
WHEN NEW.status <> OLD.status AND NOT (
  (OLD.status = 'draft' AND NEW.status IN ('verify', 'completed', 'held', 'cancelled')) OR
  (OLD.status = 'verify' AND NEW.status IN ('completed', 'held', 'cancelled'))
)
BEGIN SELECT RAISE(ABORT, 'INVALID_STATE_TRANSITION'); END;
--> statement-breakpoint
CREATE TRIGGER bank_transfers_verified_choice BEFORE UPDATE ON bank_transfers
WHEN NEW.final_choice = 'verified' AND OLD.final_choice IS NULL AND OLD.status <> 'verify'
BEGIN SELECT RAISE(ABORT, 'INVALID_VERIFIED_CHOICE'); END;
--> statement-breakpoint
CREATE TRIGGER ledger_entries_match_transfer BEFORE INSERT ON ledger_entries
WHEN NOT EXISTS (
  SELECT 1 FROM bank_transfers t JOIN accounts a ON a.id = NEW.account_id
  WHERE t.id = NEW.transfer_id AND t.status = 'completed' AND t.amount = NEW.amount
    AND t.completed_at = NEW.created_at AND a.balance = NEW.balance_after
    AND ((NEW.direction = 'debit' AND t.from_account_id = NEW.account_id)
      OR (NEW.direction = 'credit' AND t.to_account_id = NEW.account_id))
)
BEGIN SELECT RAISE(ABORT, 'INVALID_LEDGER_ENTRY'); END;
--> statement-breakpoint
CREATE TRIGGER bank_transfers_no_delete BEFORE DELETE ON bank_transfers
BEGIN SELECT RAISE(ABORT, 'IMMUTABLE_TRANSFER'); END;
--> statement-breakpoint
CREATE TRIGGER ledger_entries_no_update BEFORE UPDATE ON ledger_entries
BEGIN SELECT RAISE(ABORT, 'IMMUTABLE_LEDGER'); END;
--> statement-breakpoint
CREATE TRIGGER ledger_entries_no_delete BEFORE DELETE ON ledger_entries
BEGIN SELECT RAISE(ABORT, 'IMMUTABLE_LEDGER'); END;
--> statement-breakpoint
CREATE TRIGGER audit_events_no_update BEFORE UPDATE ON audit_events
BEGIN SELECT RAISE(ABORT, 'IMMUTABLE_AUDIT_EVENT'); END;
--> statement-breakpoint
CREATE TRIGGER audit_events_no_delete BEFORE DELETE ON audit_events
BEGIN SELECT RAISE(ABORT, 'IMMUTABLE_AUDIT_EVENT'); END;
--> statement-breakpoint
CREATE TRIGGER watchlist_fixture_insert BEFORE INSERT ON watchlist
WHEN NEW.account_id NOT IN ('acc-sample-relative', 'acc-sample-school', 'acc-sample-bills', 'acc-sample-watch-one', 'acc-sample-watch-two')
BEGIN SELECT RAISE(ABORT, 'WATCHLIST_FIXTURE_ONLY'); END;
--> statement-breakpoint
CREATE TRIGGER watchlist_fixture_update BEFORE UPDATE OF account_id ON watchlist
WHEN NEW.account_id NOT IN ('acc-sample-relative', 'acc-sample-school', 'acc-sample-bills', 'acc-sample-watch-one', 'acc-sample-watch-two')
BEGIN SELECT RAISE(ABORT, 'WATCHLIST_FIXTURE_ONLY'); END;
--> statement-breakpoint
-- Một UPDATE chạy toàn bộ trigger trong cùng giao dịch SQLite/D1.
-- RAISE(ABORT) hủy statement gồm mọi tác động trigger; db.batch phải rollback khi lỗi.
-- Không INSERT OR IGNORE: thiếu bất cứ bước nào đều hủy ghi sổ.
CREATE TRIGGER bank_transfers_complete AFTER UPDATE OF status ON bank_transfers
WHEN OLD.status <> 'completed' AND NEW.status = 'completed'
BEGIN
  SELECT CASE WHEN NOT EXISTS (SELECT 1 FROM accounts WHERE id = NEW.from_account_id AND status = 'active')
    OR NOT EXISTS (SELECT 1 FROM accounts WHERE id = NEW.to_account_id AND status = 'active')
    THEN RAISE(ABORT, 'ACCOUNT_FROZEN') END;
  UPDATE accounts SET balance = balance - NEW.amount
    WHERE id = NEW.from_account_id AND (balance >= NEW.amount OR (kind = 'system' AND number = 'NGUON-NAP-THU'));
  SELECT CASE WHEN changes() <> 1 THEN RAISE(ABORT, 'INSUFFICIENT_BALANCE') END;
  UPDATE accounts SET balance = balance + NEW.amount WHERE id = NEW.to_account_id;
  SELECT CASE WHEN changes() <> 1 THEN RAISE(ABORT, 'RECIPIENT_NOT_FOUND') END;
  UPDATE bank_transfers SET completed_at = COALESCE(NEW.completed_at, CAST(strftime('%s', 'now') AS INTEGER) * 1000
    + CAST(substr(strftime('%f', 'now'), 4, 3) AS INTEGER)) WHERE id = NEW.id;
  INSERT INTO ledger_entries (id, transfer_id, account_id, direction, amount, balance_after, created_at)
    SELECT NEW.id || ':debit', NEW.id, a.id, 'debit', NEW.amount, a.balance, t.completed_at
    FROM accounts a JOIN bank_transfers t ON t.id = NEW.id WHERE a.id = NEW.from_account_id;
  SELECT CASE WHEN changes() <> 1 THEN RAISE(ABORT, 'MISSING_DEBIT') END;
  INSERT INTO ledger_entries (id, transfer_id, account_id, direction, amount, balance_after, created_at)
    SELECT NEW.id || ':credit', NEW.id, a.id, 'credit', NEW.amount, a.balance, t.completed_at
    FROM accounts a JOIN bank_transfers t ON t.id = NEW.id WHERE a.id = NEW.to_account_id;
  SELECT CASE WHEN changes() <> 1 THEN RAISE(ABORT, 'MISSING_CREDIT') END;
  INSERT INTO notifications (id, user_id, kind, title, body, transfer_id, created_at)
    SELECT NEW.id || ':debit', a.user_id, 'debit', 'Đã chuyển tiền mô phỏng',
      'Đã trừ ' || NEW.amount || ' đồng tiền thử. Số dư: ' || a.balance || ' đồng.', NEW.id, t.completed_at
    FROM accounts a JOIN bank_transfers t ON t.id = NEW.id WHERE a.id = NEW.from_account_id;
  SELECT CASE WHEN changes() <> 1 THEN RAISE(ABORT, 'MISSING_SENDER_NOTIFICATION') END;
  INSERT INTO notifications (id, user_id, kind, title, body, transfer_id, created_at)
    SELECT NEW.id || ':credit', a.user_id, 'credit', 'Đã nhận tiền mô phỏng',
      'Đã cộng ' || NEW.amount || ' đồng tiền thử. Số dư: ' || a.balance || ' đồng.', NEW.id, t.completed_at
    FROM accounts a JOIN bank_transfers t ON t.id = NEW.id WHERE a.id = NEW.to_account_id;
  SELECT CASE WHEN changes() <> 1 THEN RAISE(ABORT, 'MISSING_RECIPIENT_NOTIFICATION') END;
  INSERT INTO audit_events (id, user_id, transfer_id, kind, detail_json, created_at)
    SELECT NEW.id || ':completed', a.user_id, NEW.id, 'transfer.completed',
      json_object('kind', NEW.kind, 'fromAccountId', NEW.from_account_id,
        'toAccountId', NEW.to_account_id, 'amount', NEW.amount), t.completed_at
    FROM accounts a JOIN bank_transfers t ON t.id = NEW.id WHERE a.id = NEW.from_account_id;
  SELECT CASE WHEN changes() <> 1 THEN RAISE(ABORT, 'MISSING_COMPLETION_AUDIT') END;
END;
--> statement-breakpoint
-- Danh tính hoàn toàn hư cấu; system không có mật khẩu/PIN và không đăng nhập.
-- Năm đối ứng có chủ riêng để giữ một payment account mỗi người dùng.
INSERT INTO users (id, display_name, kind, created_at) VALUES
  ('usr-system-source', 'Nguồn nạp thử TechIn Bank', 'system', 1796086800000),
  ('usr-sample-relative', 'An Mây Hư Cấu', 'system', 1796086800000),
  ('usr-sample-school', 'Trường Mây Tím Hư Cấu', 'system', 1796086800000),
  ('usr-sample-bills', 'Dịch vụ Đom Đóm Hư Cấu', 'system', 1796086800000),
  ('usr-sample-watch-one', 'Hạ Sao Hư Cấu', 'system', 1796086800000),
  ('usr-sample-watch-two', 'Lam Sương Hư Cấu', 'system', 1796086800000);
--> statement-breakpoint
-- Số payment: 12 chữ số, chữ số cuối kiểm Luhn; API chịu trách nhiệm kiểm Luhn.
-- Tất cả số dư seed = 0; mọi khoản cấp tiền phải đi qua topup và sổ cái.
INSERT INTO accounts (id, user_id, number, name, kind, created_at) VALUES
  ('acc-system-source', 'usr-system-source', 'NGUON-NAP-THU', 'Nguồn nạp thử TechIn Bank', 'system', 1796086800000),
  ('acc-sample-relative', 'usr-sample-relative', '880000000013', 'An Mây Hư Cấu', 'payment', 1796086800000),
  ('acc-sample-school', 'usr-sample-school', '880000000021', 'Trường Mây Tím Hư Cấu', 'payment', 1796086800000),
  ('acc-sample-bills', 'usr-sample-bills', '880000000039', 'Dịch vụ Đom Đóm Hư Cấu', 'payment', 1796086800000),
  ('acc-sample-watch-one', 'usr-sample-watch-one', '880000000047', 'Hạ Sao Hư Cấu', 'payment', 1796086800000),
  ('acc-sample-watch-two', 'usr-sample-watch-two', '880000000054', 'Lam Sương Hư Cấu', 'payment', 1796086800000);
--> statement-breakpoint
INSERT INTO watchlist (account_id, reason, source) VALUES
  ('acc-sample-watch-one', 'Tài khoản hư cấu để thử tình huống yêu cầu chuyển vào tài khoản an toàn.', 'sandbox-fixture'),
  ('acc-sample-watch-two', 'Tài khoản hư cấu để thử cảnh báo người nhận trong danh sách mô phỏng.', 'sandbox-fixture');
