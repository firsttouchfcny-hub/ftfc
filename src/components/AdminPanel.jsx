import { useState, useEffect } from 'react';
import { db } from '../firebase/config';
import {
  doc, setDoc, getDoc, updateDoc, deleteDoc, writeBatch,
  collection, query, where, getDocs,
} from 'firebase/firestore';
import {
  normalizeName, parseNames, renumberStrikes, strikeOffenseAt, offenseDateToMs,
  formatDateShort, getCurrentYear, buildFlatList, getEasternNow,
  getRollCallPhase, isRollCallOpen, toE164,
} from '../utils/helpers';
import { accountRef, findAccountByName, ensureAccount, ensureAccountByPhone } from '../utils/identity';
import InviteManager from './InviteManager';
import { ask } from '../utils/dialog';

export default function AdminPanel({ session, players, today, adminName }) {
  const [bulkAddInput, setBulkAddInput]   = useState('');
  const [strikeInput, setStrikeInput]     = useState('');
  const [strikeDate, setStrikeDate]       = useState(''); // '' = today
  const [strikeLog, setStrikeLog]         = useState([]);
  const [showStrikeLog, setShowStrikeLog] = useState(false);
  const [toast, setToast]                 = useState('');
  const [toastError, setToastError]       = useState(false);
  const [manageInput, setManageInput]     = useState('');
  const [admins, setAdmins]               = useState([]);

  useEffect(() => {
    if (showStrikeLog) loadStrikeLog();
  }, [showStrikeLog]);

  useEffect(() => { loadAdmins(); }, []);

  const loadAdmins = async () => {
    try {
      const snap = await getDocs(query(collection(db, 'accounts'), where('isAdmin', '==', true)));
      setAdmins(
        snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (a.name || a.id).localeCompare(b.name || b.id))
      );
    } catch (err) {
      console.error('load admins', err);
    }
  };

  const flash = (msg, isError = false) => {
    setToast(isError ? `❌ ${msg}` : msg);
    setToastError(isError);
    setTimeout(() => setToast(''), 5000);
  };

  const fireError = (action, err) => {
    console.error(action, err);
    const msg = err?.code === 'permission-denied'
      ? `Permission denied — check Firestore security rules in Firebase console.`
      : `${action} failed: ${err?.message || err}`;
    flash(msg, true);
  };

  const loadStrikeLog = async () => {
    const year = getCurrentYear();
    const q = query(collection(db, 'strikes'), where('year', 'in', [year, year - 1]));
    const snap = await getDocs(q);
    const now = Date.now();
    const list = snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .map((x) => ({ ...x, banActive: (x.suspendedUntil || 0) > now }))
      .sort((a, b) => strikeOffenseAt(b) - strikeOffenseAt(a));
    setStrikeLog(list);
  };

  // ── Helpers ──────────────────────────────────────────────────────────────

  async function getOrCreateSession() {
    const ref = doc(db, 'sessions', today);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        date: today,
        isOpen: false,
        createdAt: Date.now(),
      });
    }
    return ref;
  }

  async function updateSession(data) {
    const ref = await getOrCreateSession();
    await updateDoc(ref, data);
  }

  // A player is now its own document in the session's players subcollection.
  const playerDoc = (id) => doc(db, 'sessions', today, 'players', id);

  // ── Roll call ─────────────────────────────────────────────────────────────

  // Roll call follows the Eastern-time schedule (opens 3 PM) unless an admin
  // overrides it for the day. Override is stored per-session, so it auto-resets.
  const setRollOverride = async (value) => {
    try {
      const ref = await getOrCreateSession();
      // Tag the override with the current phase so it auto-expires at the next
      // scheduled transition (a morning "Close" won't block the 3 PM open).
      await updateDoc(ref, { override: value, overridePhase: value ? getRollCallPhase() : null });
      flash(
        value === 'open'   ? '✅ Roll call forced open'   :
        value === 'closed' ? '🔴 Roll call forced closed' :
                             '↩️ Back to automatic schedule'
      );
    } catch (err) {
      fireError('Set roll call', err);
    }
  };

  const handleResetList = async () => {
    if (!(await ask({
      headline: 'Reset the player list for today?',
      body: 'This cannot be undone.',
      confirmLabel: 'Reset list',
      danger: true,
    }))) return;
    try {
      // Delete every player doc in one atomic batch (batching is the right tool
      // here: one admin clearing many docs at once, not many clients contending).
      const snap = await getDocs(collection(db, 'sessions', today, 'players'));
      const batch = writeBatch(db);
      snap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
      await updateSession({ isOpen: false, drops: [] });
      flash('List reset');
    } catch (err) {
      fireError('Reset list', err);
    }
  };

  // ── Bulk add ─────────────────────────────────────────────────────────────

  const handleBulkAdd = async () => {
    const names = parseNames(bulkAddInput);
    if (!names.length) return;

    await getOrCreateSession();
    const existingNames = new Set((players || []).map((p) => p.name.toLowerCase()));
    const existingUids  = new Set((players || []).map((p) => p.uid).filter(Boolean));

    try {
      const batch = writeBatch(db);
      let added = 0;
      for (const name of names) {
        if (existingNames.has(name.toLowerCase())) continue;
        // Resolve (or create) the person's account so the row ties to a real
        // identity by uid, carries any existing admin flag, and shows the
        // canonical name.
        const acct = await ensureAccount(name);
        // Already on today's list under a different name? Same person → skip.
        if (existingUids.has(acct.uid)) continue;
        // Key the row by the person's uid (not the typed name), so if they later
        // self-sign-up it lands on THIS row instead of forking a duplicate.
        const id = acct.uid;
        batch.set(playerDoc(id), {
          name: acct.name,
          deviceId: `admin-${normalizeName(acct.name)}`,
          uid: acct.uid,
          isAdmin: acct.isAdmin || false,
          plusOnes: 0,
          priority: false,
          signedUp: true, // admin put them on the list → a real entry, not gear-only
          // +added keeps a stable signup order within one batch (same-ms writes).
          signedUpAt: Date.now() + added,
        }, { merge: true });
        existingNames.add(acct.name.toLowerCase());
        existingUids.add(acct.uid);
        added++;
      }
      await batch.commit();
      setBulkAddInput('');
      flash(`Added ${added} player(s)`);
    } catch (err) {
      fireError('Bulk add', err);
    }
  };

  // ── Per-player controls ───────────────────────────────────────────────────

  const handleUpdatePlusOnes = async (playerId, value) => {
    try {
      const val = Math.max(0, parseInt(value, 10) || 0);
      const p = (players || []).find((x) => x.id === playerId);
      const cur = p?.plusOnes || 0;
      const hts = p?.signedUpAt || 0;
      // Keep per-guest add-times: existing +1s keep theirs (backfilled to signup
      // time), newly added ones get "now" so they fall to the back of the list.
      const times = Array.isArray(p?.plusOnesAt) ? p.plusOnesAt.slice(0, cur) : [];
      while (times.length < cur) times.push(hts);
      if (val > times.length) { const now = Date.now(); while (times.length < val) times.push(now); }
      else times.length = val;
      await updateDoc(playerDoc(playerId), { plusOnes: val, plusOnesAt: times });
    } catch (err) {
      fireError('Update +1s', err);
    }
  };

  // Priority is per-day only: it pins the player to the top of THIS session's
  // list. It does NOT grant admin credentials (those come only from the
  // password login) and never touches the player's profile.
  const handleTogglePriority = async (playerId, current) => {
    try {
      await updateDoc(playerDoc(playerId), { priority: !current });
    } catch (err) {
      fireError('Toggle priority', err);
    }
  };

  // Admin is a flag on the person's ACCOUNT (keyed by uid) — so it follows them
  // across name/phone changes and can't be lost to a duplicate. We also tag the
  // roster entry so the badge shows immediately on today's list.
  const handleToggleAdmin = async (playerId, uid, name, current) => {
    try {
      const newVal = !current;
      await updateDoc(playerDoc(playerId), { isAdmin: newVal });
      const acct = uid ? { uid } : await ensureAccount(name);
      await setDoc(accountRef(acct.uid), { isAdmin: newVal }, { merge: true });
      loadAdmins();
    } catch (err) {
      fireError('Toggle admin', err);
    }
  };

  // ── Manage admins & verification BY NAME. Resolves the name to the person's
  // account (creating one if they've never signed up) and flags THAT — the
  // single source of truth for admin power and the verify override. ────────────
  const handleGrantAdminByName = async () => {
    const name = manageInput.trim();
    if (!name) return;
    try {
      const acct = await ensureAccount(name);
      await setDoc(accountRef(acct.uid), { isAdmin: true }, { merge: true });
      setManageInput('');
      flash(`${name} is now an admin.`);
      loadAdmins();
    } catch (err) {
      fireError('Make admin', err);
    }
  };

  const handleRevokeAdmin = async (uid, name) => {
    try {
      await setDoc(accountRef(uid), { isAdmin: false }, { merge: true });
      flash(`Removed admin from ${name || uid}.`);
      loadAdmins();
    } catch (err) {
      fireError('Remove admin', err);
    }
  };

  // Safety valve: manually mark a player verified when their phone can't complete
  // SMS verification, so the sign-up gate never permanently locks anyone out.
  const handleMarkVerifiedByName = async () => {
    const name = manageInput.trim();
    if (!name) return;
    try {
      const acct = await ensureAccount(name);
      await setDoc(accountRef(acct.uid), {
        phoneVerified: true, phoneVerifiedByAdmin: true, phoneVerifiedAt: Date.now(),
      }, { merge: true });
      setManageInput('');
      flash(`${name} marked verified (admin override).`);
    } catch (err) {
      fireError('Mark verified', err);
    }
  };

  const handleRemovePlayer = async (playerId) => {
    try {
      await deleteDoc(playerDoc(playerId));
    } catch (err) {
      fireError('Remove player', err);
    }
  };

  // ── Strikes ───────────────────────────────────────────────────────────────

  // Every active strike (any year) for a person — counted across BOTH the new uid
  // key and the legacy normalized-name key, so switching the key never loses
  // history and a person's escalation count can't be split by a name variant.
  // Returns the raw strike docs (id + data), deduped.
  const activeStrikesFor = async (acct, excludeId = null) => {
    const seen = new Map();
    for (const key of [acct.uid, normalizeName(acct.name || '')]) {
      if (!key) continue;
      const snap = await getDocs(query(collection(db, 'strikes'), where('playerId', '==', key)));
      snap.docs.forEach((d) => seen.set(d.id, d.data()));
    }
    return [...seen.entries()]
      .filter(([id, s]) => id !== excludeId && !s.undone)
      .map(([id, s]) => ({ id, ...s }));
  };

  // Renumber a person's active strikes by offense date (`excludeId` = a strike
  // being undone, marked undone in the same batch), give each its ban from
  // its own offense date, and set the account's live suspension (if any).
  // `add` is a new strike to record in the SAME atomic batch, so a dropped
  // connection can never leave a strike saved but unnumbered.
  const syncStrikes = async (acct, year, { excludeId = null, add = null } = {}) => {
    const all = await activeStrikesFor(acct, excludeId);
    const strikes = all.filter((s) => s.year === year);
    const otherYears = all.filter((s) => s.year !== year);
    const batch = writeBatch(db);
    if (excludeId) batch.update(doc(db, 'strikes', excludeId), { undone: true });
    let newRef = null;
    if (add) {
      newRef = doc(collection(db, 'strikes'));
      strikes.push({ id: newRef.id, ...add });
    }
    const { updates, suspendedUntil } = renumberStrikes(strikes, undefined, otherYears);
    const byId = new Map(strikes.map((x) => [x.id, x]));
    for (const u of updates) {
      const cur = byId.get(u.id);
      if (newRef && u.id === newRef.id) {
        batch.set(newRef, { ...add, strikeNumber: u.strikeNumber, suspendedUntil: u.suspendedUntil });
      } else if (cur.strikeNumber !== u.strikeNumber || cur.suspendedUntil !== u.suspendedUntil) {
        batch.update(doc(db, 'strikes', u.id), { strikeNumber: u.strikeNumber, suspendedUntil: u.suspendedUntil });
      }
    }
    batch.set(accountRef(acct.uid),
      suspendedUntil ? { suspendedUntil, suspensionType: 'strike' } : { suspendedUntil: null, suspensionType: null },
      { merge: true });
    await batch.commit();
  };

  const handleIssueStrikes = async () => {
    const entries = parseNames(strikeInput);
    if (!entries.length) return;
    try {
      const offenseAt = offenseDateToMs(strikeDate);
      const year = new Date(offenseAt).getFullYear();
      for (const entry of entries) {
        // Resolve to the ONE canonical account by phone (preferred) or name, so a
        // strike always attaches to the right person — "Miguel C", "Miguel
        // Cevallos", or his number all land on the same account and never split.
        const e164 = toE164(entry);
        const acct = e164 ? await ensureAccountByPhone(e164) : await ensureAccount(entry);
        // Record the strike on its offense date (may be in the past — it still
        // counts even if the ban is already served), then renumber all of the
        // person's strikes chronologically and recompute every ban.
        await syncStrikes(acct, year, { add: {
          playerName: acct.name, playerId: acct.uid, playerUid: acct.uid,
          issuedAt: Date.now(), offenseAt, year, undone: false, issuedBy: adminName || 'admin',
        } });
      }
      setStrikeInput('');
      setStrikeDate('');
      flash(`Strike(s) issued to ${entries.length} player(s)${strikeDate ? ` for ${formatDateShort(offenseAt)}` : ''}`);
      if (showStrikeLog) loadStrikeLog();
    } catch (err) {
      fireError('Issue strikes', err);
    }
  };

  const handleUndoStrike = async (strike) => {
    try {
      // Resolve the struck person's account: prefer the uid the strike carries
      // (new strikes) and fall back to the name (legacy strikes).
      const acct = strike.playerUid
        ? { uid: strike.playerUid, name: strike.playerName }
        : await findAccountByName(strike.playerName);
      if (acct) await syncStrikes(acct, strike.year ?? getCurrentYear(), { excludeId: strike.id });
      else await updateDoc(doc(db, 'strikes', strike.id), { undone: true });
      loadStrikeLog();
      flash('Strike undone');
    } catch (err) {
      fireError('Undo strike', err);
    }
  };

  // ── Render ────────────────────────────────────────────────────────────────

  const mainPlayers = buildFlatList(players || []).filter((p) => p.isMainEntry);

  const phase    = getRollCallPhase();           // closed | admins-only | open
  const rollOpen = isRollCallOpen(session);
  // An override only counts while we're still in the phase it was set in.
  const overrideActive = session?.override && session?.overridePhase === phase
    ? session.override : null;                   // 'open' | 'closed' | null
  const stateLabel = rollOpen ? 'OPEN' : phase === 'admins-only' ? 'ADMINS ONLY' : 'CLOSED';

  return (
    <div className="admin-panel">
      <h3 className="admin-panel-title">⚙️ Admin Panel</h3>

      {toast && <div className={`admin-toast${toastError ? ' admin-toast-error' : ''}`}>{toast}</div>}

      {/* Roll Call */}
      <div className="admin-block">
        <h4>Roll Call</h4>
        <p className="admin-hint">
          Auto: resets 10:00 AM ET · opens to all 3:00 PM ET · now{' '}
          <strong>{stateLabel}</strong>
          {overrideActive && <span> (manual override: {overrideActive})</span>}
        </p>
        <div className="btn-row">
          {!rollOpen ? (
            <button className="btn btn-success" onClick={() => setRollOverride('open')}>
              Open Now
            </button>
          ) : (
            <button className="btn btn-danger" onClick={() => setRollOverride('closed')}>
              Close Now
            </button>
          )}
          {overrideActive && (
            <button className="btn btn-ghost" onClick={() => setRollOverride(null)}>
              Back to Auto
            </button>
          )}
          <button className="btn btn-danger" onClick={handleResetList}>
            Reset List
          </button>
        </div>
      </div>

      {/* Invite-only: single-use links for new members */}
      <InviteManager adminName={adminName} />

      {/* Bulk Add */}
      <div className="admin-block">
        <h4>Bulk Add Players</h4>
        <textarea
          className="admin-textarea"
          placeholder="Names separated by commas or line breaks…"
          value={bulkAddInput}
          onChange={(e) => setBulkAddInput(e.target.value)}
          rows={4}
        />
        <button className="btn btn-primary" onClick={handleBulkAdd}>
          Add to List
        </button>
      </div>

      {/* Manage Admins & Verification */}
      <div className="admin-block">
        <h4>Admins &amp; Verification</h4>
        <p className="admin-hint">
          Assign admin roles, or manually mark a player verified (safety valve if
          their phone can’t get the SMS code). Works by name — even if they’re not
          on today’s list.
        </p>
        <input
          className="form-input"
          placeholder="Player’s name…"
          value={manageInput}
          onChange={(e) => setManageInput(e.target.value)}
        />
        <div className="btn-row">
          <button className="btn btn-primary" onClick={handleGrantAdminByName}>
            Make admin
          </button>
          <button className="btn btn-success" onClick={handleMarkVerifiedByName}>
            Mark verified
          </button>
        </div>
        {admins.length > 0 && (
          <div className="admin-player-list" style={{ marginTop: 10 }}>
            {admins.map((a) => (
              <div key={a.id} className="admin-player-row">
                <span className="admin-player-name">
                  {a.name || a.id}
                  <span className="badge badge-admin">Admin</span>
                  {a.phoneVerified && (
                    <span className="badge badge-verified">Verified ✓</span>
                  )}
                </span>
                <button
                  className="btn btn-ghost btn-sm"
                  onClick={() => handleRevokeAdmin(a.id, a.name)}
                >
                  Remove admin
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Manage Players */}
      {mainPlayers.length > 0 && (
        <div className="admin-block">
          <h4>Manage Players <span className="count-badge">{mainPlayers.length}</span></h4>
          <div className="admin-player-list">
            {mainPlayers.map((p) => (
              <div key={p.id} className="admin-player-row">
                <span className="admin-player-name">
                  {p.name}
                  {p.isAdmin && <span className="badge badge-admin">Admin</span>}
                  {p.priority && <span className="badge badge-priority">Priority</span>}
                </span>
                <div className="admin-controls">
                  <label className="ctrl-label">
                    +1s
                    <select
                      className="plusone-select"
                      value={p.plusOnes || 0}
                      onChange={(e) => handleUpdatePlusOnes(p.id, e.target.value)}
                    >
                      {[0, 1, 2, 3, 4, 5].map((n) => (
                        <option key={n} value={n}>{n}</option>
                      ))}
                    </select>
                  </label>
                  <label className="ctrl-label">
                    <input
                      type="checkbox"
                      checked={p.priority || false}
                      onChange={() => handleTogglePriority(p.id, p.priority)}
                    />
                    Priority
                  </label>
                  <label className="ctrl-label">
                    <input
                      type="checkbox"
                      checked={p.isAdmin || false}
                      onChange={() => handleToggleAdmin(p.id, p.uid, p.name, p.isAdmin)}
                    />
                    Admin
                  </label>
                  <button
                    className="btn btn-sm btn-danger"
                    onClick={() => handleRemovePlayer(p.id)}
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Issue Strikes */}
      <div className="admin-block">
        <h4>Issue Strikes</h4>
        <textarea
          className="admin-textarea"
          placeholder="Phone numbers (best) or names, comma/line separated…"
          value={strikeInput}
          onChange={(e) => setStrikeInput(e.target.value)}
          rows={3}
        />
        <label className="strike-date-row">
          Offense date
          <input
            type="date"
            className="admin-input"
            value={strikeDate || getEasternNow().dateKey}
            min={`${getCurrentYear() - 1}-01-01`}
            max={getEasternNow().dateKey}
            onChange={(e) => setStrikeDate(e.target.value === getEasternNow().dateKey ? '' : e.target.value)}
          />
        </label>
        {strikeDate && (
          <p className="admin-hint">
            Backdated: the ban runs from this date, and strikes are numbered in date order.
            If it's already served, it's recorded but no ban applies.
            {!strikeDate.startsWith(String(getCurrentYear())) &&
              ` It counts toward ${strikeDate.slice(0, 4)}, not this year.`}
          </p>
        )}
        <button className="btn btn-primary" onClick={handleIssueStrikes}>
          ⚡ Issue Strikes
        </button>
      </div>

      {/* Strike Log */}
      <div className="admin-block">
        <button
          className="btn btn-ghost btn-full"
          onClick={() => setShowStrikeLog(!showStrikeLog)}
        >
          {showStrikeLog ? '▲ Hide Strike Log' : '▼ View Strike Log'}
        </button>

        {showStrikeLog && (
          <div className="strike-log">
            {strikeLog.length === 0 ? (
              <p className="log-empty">No strikes this year or last year.</p>
            ) : (
              strikeLog.map((s) => (
                <div key={s.id} className={`strike-entry${s.undone ? ' undone' : ''}`}>
                  <div className="strike-meta">
                    <strong>{s.playerName}</strong>
                    <span className="strike-num">Strike #{s.strikeNumber}</span>
                    <span className="strike-date">
                      {formatDateShort(strikeOffenseAt(s))}
                      {s.offenseAt && formatDateShort(s.offenseAt) !== formatDateShort(s.issuedAt) &&
                        ` · logged ${formatDateShort(s.issuedAt)}`}
                      {s.issuedBy && ` · by ${s.issuedBy}`}
                    </span>
                    {!s.undone && s.suspendedUntil && (
                      <span className="strike-ban">
                        {s.banActive ? 'Banned until' : 'Served · ended'} {formatDateShort(s.suspendedUntil)}
                      </span>
                    )}
                    {s.undone && <span className="badge badge-undone">Undone</span>}
                  </div>
                  {!s.undone && (
                    <button
                      className="btn btn-sm btn-ghost"
                      onClick={() => handleUndoStrike(s)}
                    >
                      Undo
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
