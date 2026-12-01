/*
 * Gathers the facts evaluateRisk() scores, from what the server recorded itself.
 * Read-only, one D1 batch. Nothing here comes from the request body except the
 * behaviour measurements, and those are only used to cross-check the server clock.
 *
 * Audit kinds this relies on (written by auth and transfers): 'login' and 'registered'
 * with detail {client}, 'login_failed', 'password_changed', 'pin_changed', 'pin_failed'.
 */
const HOUR = 3600000;
const DAY = 86400000;
// Just under the 5M question and the 10M OTP limits (see risk/engine.js STRUCTURING_NEAR_LIMIT).
const NEAR_LIMITS = [[4500000, 5000000], [9000000, 9999999]];
const nearLimit = amount => NEAR_LIMITS.some(([low, high]) => amount >= low && amount <= high);

/**
 * @param db       D1 binding
 * @param transfer { id, from_account_id, to_account_id, amount, created_at } — the draft being confirmed
 * @param account  { id, balance, created_at } — the sender's account, read in the same request
 * @param session  { createdAt, clientHash } — clientHash is the hash of the long-lived device cookie
 */
export async function gatherFacts(db, { transfer, account, userId, session, features, now }) {
  const from = transfer.from_account_id, to = transfer.to_account_id;
  const q = (sql, args) => db.prepare(sql).bind(...args);
  const rows = await db.batch([
    q(`SELECT
        -- A payee stays "new" for its first 24 hours: one successful small payment must not turn
        -- an unknown account into a trusted one for the transfers that follow.
        (SELECT COUNT(*) FROM bank_transfers WHERE from_account_id = ?1 AND to_account_id = ?2 AND kind = 'transfer' AND status = 'completed' AND completed_at <= ?3) AS paidBefore,
        (SELECT COUNT(*) FROM watchlist WHERE account_id = ?2) AS flagged,
        (SELECT created_at FROM accounts WHERE id = ?2) AS payeeCreated,
        (SELECT COUNT(DISTINCT from_account_id) FROM bank_transfers WHERE to_account_id = ?2 AND kind = 'transfer' AND status = 'completed' AND completed_at > ?3) AS distinctSenders,
        (SELECT COUNT(*) FROM bank_transfers WHERE from_account_id = ?1 AND kind = 'transfer' AND status = 'completed') AS completedCount,
        (SELECT MAX(created_at) FROM audit_events WHERE user_id = ?4 AND kind = 'password_changed') AS passwordChanged,
        (SELECT MAX(created_at) FROM audit_events WHERE user_id = ?4 AND kind = 'pin_changed') AS pinChanged,
        (SELECT COUNT(*) FROM audit_events WHERE user_id = ?4 AND kind = 'login_failed' AND created_at > ?3) AS failedLogins,
        (SELECT COUNT(*) FROM audit_events WHERE transfer_id = ?5 AND kind = 'pin_failed') AS pinFailures,
        (SELECT COUNT(*) FROM sessions WHERE user_id = ?4 AND expires_at > ?6) AS activeSessions,
        (SELECT COUNT(*) FROM audit_events WHERE user_id = ?4 AND kind IN ('login', 'registered') AND created_at < ?7) AS priorLogins,
        (SELECT COUNT(*) FROM audit_events WHERE user_id = ?4 AND kind IN ('login', 'registered') AND created_at < ?7
           AND json_extract(detail_json, '$.client') = ?8) AS sameClient`,
      [from, to, now - DAY, userId, transfer.id, now, session.createdAt, session.clientHash]),
    // Every outgoing attempt in the last day except drafts and this one, stopped ones included.
    q(`SELECT to_account_id AS payee, amount, status, COALESCE(completed_at, created_at) AS at,
        json_extract(risk_json, '$.action') AS action
       FROM bank_transfers WHERE from_account_id = ? AND kind = 'transfer' AND id <> ? AND status <> 'draft'
        AND created_at > ? ORDER BY at ASC LIMIT 500`, [from, transfer.id, now - DAY]),
    // Payees first paid within the day, and what they have received from this account since.
    q(`SELECT COUNT(*) AS n, COALESCE(SUM(total), 0) AS total FROM (SELECT MIN(completed_at) AS first, SUM(amount) AS total FROM bank_transfers
       WHERE from_account_id = ? AND kind = 'transfer' AND status = 'completed' GROUP BY to_account_id HAVING first > ?)`, [from, now - DAY]),
    q(`SELECT amount FROM bank_transfers WHERE from_account_id = ? AND kind = 'transfer' AND status = 'completed'
       ORDER BY completed_at DESC LIMIT 50`, [from]),
    // Money from another customer; sandbox top-ups do not count as pass-through funds.
    q(`SELECT amount, completed_at AS at FROM bank_transfers WHERE to_account_id = ? AND kind = 'transfer' AND status = 'completed'
       ORDER BY completed_at DESC LIMIT 1`, [from]),
    // Reports by other customers about the payee; the sender's own report does not count against their own transfer.
    q('SELECT COUNT(DISTINCT user_id) AS n FROM reports WHERE account_id = ? AND user_id <> ?', [to, userId]),
    q('SELECT principal, disbursed_at AS at FROM loans WHERE account_id = ? ORDER BY disbursed_at DESC LIMIT 1', [from])
  ]);
  const [scalar] = rows[0].results;
  const recent = rows[1].results;
  const amounts = rows[3].results.map(row => row.amount).sort((a, b) => a - b);
  const inbound = rows[4].results[0];
  const loan = rows[6].results[0];
  const done = recent.filter(row => row.status === 'completed');
  const lastHour = recent.filter(row => row.at > now - HOUR);
  // Gaps between this account's last attempts, this one included; the engine reads their regularity.
  // Only the latest five gaps, so an earlier slow stretch cannot hide a metronome that started since.
  const times = [...lastHour.map(row => row.at), now].slice(-6);
  const gaps = times.slice(1).map((time, i) => time - times[i]);
  const mean = gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length;
  const since = at => at == null ? null : now - at;
  return {
    transfer: { amount: transfer.amount, balanceBefore: account.balance, msDraftToConfirm: now - transfer.created_at, pinFailures: scalar.pinFailures },
    payee: { isNew: scalar.paidBefore === 0, flagged: scalar.flagged > 0, accountAgeMs: since(scalar.payeeCreated), distinctSenders24h: scalar.distinctSenders, reports: rows[5].results[0].n },
    sender: {
      accountAgeMs: now - account.created_at, completedCount: scalar.completedCount,
      medianAmount: amounts.length ? amounts[Math.floor((amounts.length - 1) / 2)] : null,
      maxAmount: amounts.length ? amounts[amounts.length - 1] : null,
      msSinceInbound: since(inbound?.at), lastInboundAmount: inbound?.amount ?? null,
      msSinceLoan: since(loan?.at), lastLoanAmount: loan?.principal ?? null
    },
    velocity: {
      out1h: lastHour.length, out24h: recent.length,
      sumOut1h: done.filter(row => row.at > now - HOUR).reduce((sum, row) => sum + row.amount, 0),
      sumOut24h: done.reduce((sum, row) => sum + row.amount, 0),
      newPayees24h: rows[2].results[0].n,
      nearThreshold24h: recent.filter(row => nearLimit(row.amount)).length + (nearLimit(transfer.amount) ? 1 : 0),
      sumToNewPayees24h: rows[2].results[0].total,
      msSincePrevOut: recent.length ? now - recent[recent.length - 1].at : null,
      cadenceCv: gaps.length >= 4 && mean > 0 ? Math.sqrt(gaps.reduce((sum, gap) => sum + (gap - mean) ** 2, 0) / gaps.length) / mean : null,
      alerts1h: lastHour.filter(row => ['step_up', 'verify', 'hold', 'block'].includes(row.action)).length
    },
    session: {
      msSincePasswordChange: since(scalar.passwordChanged), msSincePinChange: since(scalar.pinChanged),
      failedLogins24h: scalar.failedLogins, activeSessions: scalar.activeSessions,
      newClient: scalar.priorLogins > 0 && scalar.sameClient === 0
    },
    telemetry: { claimedMs: features && Number.isFinite(features.reviewVisibleMs) && Number.isFinite(features.hiddenMs) ? features.reviewVisibleMs + features.hiddenMs : null }
  };
}
