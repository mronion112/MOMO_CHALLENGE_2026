-- D1 / SQLite. Toàn bộ số tiền là VND thử, không phải tiền thật.
CREATE TABLE workspaces (
  id TEXT PRIMARY KEY NOT NULL,
  token_hash TEXT NOT NULL UNIQUE CHECK (length(token_hash) = 64),
  balance INTEGER NOT NULL DEFAULT 20000000
    CHECK (typeof(balance) = 'integer' AND balance BETWEEN 0 AND 9007199254740991),
  created_at TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  rate_start INTEGER NOT NULL,
  rate_count INTEGER NOT NULL DEFAULT 0 CHECK (rate_count >= 0)
);
--> statement-breakpoint
CREATE INDEX workspaces_expiry ON workspaces (expires_at);
--> statement-breakpoint
CREATE TABLE session_limits (
  bucket_key TEXT PRIMARY KEY NOT NULL,
  hits INTEGER NOT NULL CHECK (hits BETWEEN 1 AND 30),
  expires_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX session_limits_expiry ON session_limits (expires_at);
--> statement-breakpoint
-- Mỗi transfer chính là một case; không có bản sao trạng thái cần đồng bộ.
CREATE TABLE transfers (
  id TEXT PRIMARY KEY NOT NULL,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  recipient TEXT NOT NULL CHECK (recipient IN ('friend', 'tuition', 'new')),
  amount INTEGER NOT NULL CHECK (typeof(amount) = 'integer' AND amount BETWEEN 1 AND 9007199254740991),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'verify', 'completed', 'held', 'cancelled')),
  context_json TEXT,
  features_json TEXT,
  assessment_json TEXT,
  final_choice TEXT CHECK (final_choice IN ('cancel', 'hold', 'verified')),
  review TEXT CHECK (review IN ('checked', 'follow_up', 'false_alarm')),
  created_at TEXT NOT NULL,
  UNIQUE (workspace_id, id),
  CHECK (
    (context_json IS NULL AND features_json IS NULL AND assessment_json IS NULL) OR
    (context_json IS NOT NULL AND features_json IS NOT NULL AND assessment_json IS NOT NULL
      AND json_valid(context_json) AND json_valid(features_json) AND json_valid(assessment_json))
  ),
  CHECK (status NOT IN ('verify', 'completed') OR assessment_json IS NOT NULL),
  CHECK (status <> 'draft' OR assessment_json IS NULL),
  CHECK (final_choice IS NULL OR
    (final_choice = 'cancel' AND status = 'cancelled') OR
    (final_choice = 'hold' AND status = 'held') OR
    (final_choice = 'verified' AND status = 'completed'))
);
--> statement-breakpoint
CREATE INDEX transfers_case_list ON transfers (workspace_id, created_at DESC, id ASC);
--> statement-breakpoint
CREATE TABLE assessments (
  id TEXT PRIMARY KEY NOT NULL,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  context_json TEXT NOT NULL CHECK (json_valid(context_json)),
  features_json TEXT NOT NULL CHECK (json_valid(features_json)),
  assessment_json TEXT NOT NULL CHECK (json_valid(assessment_json)),
  created_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX assessments_workspace ON assessments (workspace_id, id);
--> statement-breakpoint
CREATE TABLE ledger (
  transfer_id TEXT PRIMARY KEY NOT NULL,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  amount INTEGER NOT NULL CHECK (typeof(amount) = 'integer' AND amount BETWEEN 1 AND 9007199254740991),
  created_at TEXT NOT NULL,
  FOREIGN KEY (workspace_id, transfer_id) REFERENCES transfers(workspace_id, id) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX ledger_workspace ON ledger (workspace_id, transfer_id);
--> statement-breakpoint
CREATE TABLE idempotency (
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  method TEXT NOT NULL CHECK (method = 'POST'),
  path TEXT NOT NULL,
  request_key TEXT NOT NULL CHECK (length(request_key) BETWEEN 1 AND 128),
  request_body TEXT NOT NULL CHECK (json_valid(request_body)),
  owner TEXT NOT NULL,
  http_status INTEGER,
  response TEXT,
  created_at TEXT NOT NULL,
  PRIMARY KEY (workspace_id, method, path, request_key),
  CHECK ((http_status IS NULL AND response IS NULL) OR
    (http_status IS NOT NULL AND http_status BETWEEN 200 AND 599 AND response IS NOT NULL AND json_valid(response)))
);
--> statement-breakpoint
CREATE TRIGGER transfers_start_draft
BEFORE INSERT ON transfers
WHEN NEW.status <> 'draft' OR NEW.assessment_json IS NOT NULL OR NEW.final_choice IS NOT NULL
BEGIN
  SELECT RAISE(ABORT, 'INVALID_INITIAL_STATE');
END;
--> statement-breakpoint
CREATE TRIGGER transfers_immutable
BEFORE UPDATE ON transfers
WHEN NEW.id IS NOT OLD.id
  OR NEW.workspace_id IS NOT OLD.workspace_id
  OR NEW.recipient IS NOT OLD.recipient
  OR NEW.amount IS NOT OLD.amount
  OR NEW.created_at IS NOT OLD.created_at
  OR (OLD.assessment_json IS NOT NULL AND (
    NEW.context_json IS NOT OLD.context_json
    OR NEW.features_json IS NOT OLD.features_json
    OR NEW.assessment_json IS NOT OLD.assessment_json))
  OR (OLD.final_choice IS NOT NULL AND NEW.final_choice IS NOT OLD.final_choice)
BEGIN
  SELECT RAISE(ABORT, 'IMMUTABLE_TRANSFER');
END;
--> statement-breakpoint
CREATE TRIGGER transfers_state_transition
BEFORE UPDATE OF status ON transfers
WHEN NEW.status <> OLD.status AND NOT (
  (OLD.status = 'draft' AND NEW.status IN ('verify', 'completed', 'held', 'cancelled')) OR
  (OLD.status = 'verify' AND NEW.status IN ('completed', 'held', 'cancelled'))
)
BEGIN
  SELECT RAISE(ABORT, 'INVALID_STATE_TRANSITION');
END;
--> statement-breakpoint
-- Trigger chạy cùng UPDATE trạng thái và cùng batch ghi phản hồi chống lặp.
-- Thiếu tiền hoặc trùng ledger sẽ hủy toàn bộ giao dịch, không ghi nợ một phần.
CREATE TRIGGER transfers_complete_debit
AFTER UPDATE OF status ON transfers
WHEN OLD.status <> 'completed' AND NEW.status = 'completed'
BEGIN
  UPDATE workspaces SET balance = balance - NEW.amount
    WHERE id = NEW.workspace_id AND balance >= NEW.amount;
  SELECT CASE WHEN changes() <> 1 THEN RAISE(ABORT, 'INSUFFICIENT_BALANCE') END;
  INSERT INTO ledger (transfer_id, workspace_id, amount, created_at)
    VALUES (NEW.id, NEW.workspace_id, NEW.amount, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
END;
