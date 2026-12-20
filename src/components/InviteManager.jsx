import { useState, useEffect, useCallback } from 'react';
import {
  createInvite, cancelInvite, listRecentInvites, inviteStatus, inviteLink, INVITE_TTL_DAYS,
} from '../utils/invites';
import { formatDateShort } from '../utils/helpers';
import { ask, showText } from '../utils/dialog';

// Admin: create single-use invite links for new members, share them, and see
// which are still open, used (and by whom), expired or canceled.
export default function InviteManager({ adminName }) {
  const [forName, setForName] = useState('');
  const [invites, setInvites] = useState([]);
  const [fresh, setFresh] = useState(null);   // the invite just created
  const [copied, setCopied] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try { setInvites(await listRecentInvites()); }
    catch (err) { console.error('[FTFC] load invites failed:', err); }
  }, []);

  useEffect(() => {
    let alive = true;
    listRecentInvites()
      .then((list) => { if (alive) setInvites(list); })
      .catch((err) => console.error('[FTFC] load invites failed:', err));
    return () => { alive = false; };
  }, []);

  const copy = async (code) => {
    const text = inviteLink(code);
    try { await navigator.clipboard.writeText(text); }
    catch {
      await showText({
        headline: 'Copy this invite link',
        body: 'Your browser didn’t let the app copy it. It’s selected below, ready to copy.',
        value: text,
      });
    }
    setCopied(code);
    setTimeout(() => setCopied((c) => (c === code ? null : c)), 2000);
  };

  const shareText = (inv) =>
    `${inv.forName ? `Hi ${inv.forName}! ` : ''}You're invited to FTFC pickup soccer ⚽ Tap to join (this link works once, for 7 days): ${inviteLink(inv.code)}`;

  const handleCreate = async () => {
    setBusy(true); setError('');
    try {
      const inv = await createInvite({ forName, createdBy: adminName || 'admin' });
      setFresh(inv);
      setForName('');
      await load();
    } catch (err) {
      console.error('[FTFC] create invite failed:', err);
      setError('Could not create the invite. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleCancel = async (inv) => {
    if (!(await ask({
      headline: `Cancel the invite${inv.forName ? ` for ${inv.forName}` : ''}?`,
      body: 'The link will stop working.',
      confirmLabel: 'Cancel invite',
      cancelLabel: 'Keep it',
    }))) return;
    await cancelInvite(inv.code);
    if (fresh?.code === inv.code) setFresh(null);
    await load();
  };

  const open = invites.filter((i) => inviteStatus(i) === 'valid');
  const past = invites.filter((i) => inviteStatus(i) !== 'valid').slice(0, 10);

  return (
    <div className="admin-block">
      <h4>Invite a new member</h4>
      <p className="admin-hint">
        FTFC is invite-only. Each link lets <strong>one</strong> new person join and
        expires in {INVITE_TTL_DAYS} days. Existing members never need one.
      </p>
      <input
        className="form-input"
        placeholder="Their name (optional, for your records)"
        value={forName}
        onChange={(e) => setForName(e.target.value)}
        disabled={busy}
      />
      <button className="btn btn-primary" onClick={handleCreate} disabled={busy}>
        {busy ? 'Creating…' : '+ Create invite link'}
      </button>
      {error && <p className="form-error">{error}</p>}

      {fresh && inviteStatus(fresh) === 'valid' && (
        <div className="invite-fresh">
          <div className="invite-link">{inviteLink(fresh.code)}</div>
          <div className="btn-row">
            <button className="btn btn-success" onClick={() => copy(fresh.code)}>
              {copied === fresh.code ? '✓ Copied' : '📋 Copy link'}
            </button>
            <a
              className="btn btn-primary"
              href={`https://wa.me/?text=${encodeURIComponent(shareText(fresh))}`}
              target="_blank"
              rel="noreferrer"
            >
              Send on WhatsApp
            </a>
          </div>
        </div>
      )}

      {open.length > 0 && (
        <>
          <p className="admin-hint" style={{ marginTop: 12 }}><strong>Open invites ({open.length})</strong></p>
          <div className="admin-player-list">
            {open.map((i) => (
              <div key={i.code} className="admin-player-row">
                <span className="admin-player-name invite-name">
                  {i.forName || 'Unnamed'}
                  <span className="invite-meta">
                    by {i.createdBy} · <span style={{ whiteSpace: 'nowrap' }}>expires {formatDateShort(i.expiresAt)}</span>
                  </span>
                </span>
                <div className="admin-controls">
                  <button className="btn btn-sm btn-ghost" onClick={() => copy(i.code)}>
                    {copied === i.code ? '✓' : 'Copy'}
                  </button>
                  <button className="btn btn-sm btn-danger" onClick={() => handleCancel(i)}>Cancel</button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {past.length > 0 && (
        <>
          <p className="admin-hint" style={{ marginTop: 12 }}><strong>Recent</strong></p>
          <div className="admin-player-list">
            {past.map((i) => {
              const st = inviteStatus(i);
              return (
                <div key={i.code} className="admin-player-row">
                  <span className="admin-player-name invite-name">
                    {st === 'used' ? `✅ ${i.usedByName || 'Joined'}` : st === 'expired' ? '⌛ Expired' : '🚫 Canceled'}
                    <span className="invite-meta">
                      {i.forName ? `for ${i.forName} · ` : ''}by {i.createdBy}
                      {st === 'used' ? ` · joined ${formatDateShort(i.usedAt)}` : ''}
                    </span>
                  </span>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
