-- Transaction-local cleanup clock: populated and cleared in the same auth batch.
CREATE TABLE bank_cleanup (id INTEGER PRIMARY KEY CHECK(id=1), now INTEGER NOT NULL);
--> statement-breakpoint
DROP TRIGGER accounts_immutable;
--> statement-breakpoint
CREATE TRIGGER accounts_immutable BEFORE UPDATE ON accounts
WHEN NEW.id IS NOT OLD.id OR NEW.number IS NOT OLD.number
  OR NEW.kind IS NOT OLD.kind OR NEW.created_at IS NOT OLD.created_at
  OR (NEW.user_id IS NOT OLD.user_id AND NOT (
    NEW.user_id='archive:'||OLD.id AND NEW.status='frozen' AND NEW.name='Khách đã hết hạn'
    AND EXISTS(SELECT 1 FROM users u,bank_cleanup c WHERE u.id=OLD.user_id AND u.kind='guest' AND u.expires_at<=c.now)
    AND EXISTS(SELECT 1 FROM users WHERE id=NEW.user_id AND kind='system')
  ))
BEGIN SELECT RAISE(ABORT, 'IMMUTABLE_ACCOUNT'); END;
--> statement-breakpoint
DROP TRIGGER audit_events_no_delete;
--> statement-breakpoint
CREATE TRIGGER audit_events_no_delete BEFORE DELETE ON audit_events
WHEN NOT EXISTS(SELECT 1 FROM users u,bank_cleanup c WHERE u.id=OLD.user_id AND u.kind='guest' AND u.expires_at<=c.now)
BEGIN SELECT RAISE(ABORT, 'IMMUTABLE_AUDIT_EVENT'); END;
--> statement-breakpoint
DROP TRIGGER bank_transfers_no_delete;
--> statement-breakpoint
CREATE TRIGGER bank_transfers_no_delete BEFORE DELETE ON bank_transfers
WHEN OLD.status='completed'
  OR EXISTS(SELECT 1 FROM ledger_entries WHERE transfer_id=OLD.id)
  OR EXISTS(SELECT 1 FROM audit_events WHERE transfer_id=OLD.id)
  OR NOT EXISTS(SELECT 1 FROM accounts a JOIN users u ON u.id=a.user_id CROSS JOIN bank_cleanup c
    WHERE a.id IN (OLD.from_account_id,OLD.to_account_id) AND u.kind='guest' AND u.expires_at<=c.now)
BEGIN SELECT RAISE(ABORT, 'IMMUTABLE_TRANSFER'); END;
