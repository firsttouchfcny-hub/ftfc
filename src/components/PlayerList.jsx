import { useState } from 'react';
import {
  buildFlatList, getMatch2State,
  MATCH1_MAX, MATCH2_MAX, MATCH2_MIN_CONFIRM,
} from '../utils/helpers';
import { gearIcon } from '../utils/gear';

export default function PlayerList({ players: playersProp, deviceId, playerName, isOpen, loaded = true, amAdmin = false, gearPriorityNames, gearRoles }) {
  const [copied, setCopied] = useState(null); // which match was just copied
  const players = playersProp || [];
  const gearPri = gearPriorityNames || new Set();
  const roles = gearRoles || {};
  const flat = buildFlatList(players, { gearPriorityNames: gearPri, gearRoles: roles });
  const total = flat.length;

  const match1 = flat.slice(0, MATCH1_MAX);
  const match2 = flat.slice(MATCH1_MAX, MATCH2_MAX);
  const bench  = flat.slice(MATCH2_MAX);

  const match2State = getMatch2State(total);   // 'confirmed' | 'on-hold' | 'off'
  const spotsNeeded = MATCH2_MIN_CONFIRM - total;

  if (total === 0) {
    return (
      <div className="list-empty">
        {!loaded
          ? 'Loading roster…'
          : isOpen
            ? 'No players yet — be the first to sign in!'
            : 'Roll call is not open yet.'}
      </div>
    );
  }

  // Copy a match's names as plain text, one per line — ready to paste into
  // WhatsApp for the team draft (no positions, badges or emojis from the UI).
  const copyNames = async (key, list) => {
    const text = list.map((p) => p.name).join('\n');
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Fallback for in-app browsers without the async clipboard API.
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); } catch { /* noop */ }
      document.body.removeChild(ta);
    }
    setCopied(key);
    setTimeout(() => setCopied((k) => (k === key ? null : k)), 2000);
  };

  const copyBtn = (key, list) => list.length > 0 && (
    <button
      type="button"
      className="copy-names-btn"
      onClick={() => copyNames(key, list)}
      title="Copy names, one per line"
    >
      {copied === key ? '✓ Copied' : '📋 Copy'}
    </button>
  );

  const renderRow = (player, position) => {
    const isOwn =
      player.deviceId === deviceId ||
      (player.isMainEntry && player.name.toLowerCase() === playerName?.toLowerCase());

    return (
      <div key={player.id} className={`player-row${isOwn ? ' own' : ''}${player.isAdmin ? ' is-admin' : ''}`}>
        <span className="player-pos">{position}</span>
        <span className="player-name-cell">
          {isOwn && <span className="green-dot" title="You" />}
          <span className="player-name-text">{player.name}</span>
          {(() => {
            // Match the gear role by stable uid first (so a renamed row keeps its
            // badge), falling back to the name key for rows without a uid.
            const r = player.isMainEntry
              ? (roles[player.uid] || roles[player.name?.toLowerCase().trim()])
              : null;
            const bring = r?.bring || [];
            const take = r?.take || [];
            return (
              <>
                {bring.map((t) => <span key={`b${t}`} className="badge badge-bring">{gearIcon(t)} bringing</span>)}
                {take.map((t) => <span key={`t${t}`} className="badge badge-take">{gearIcon(t)} take home</span>)}
                {player.isAdmin && <span className="badge badge-admin">admin</span>}
                {!bring.length && !take.length && !player.isAdmin &&
                  gearPri.has(player.name?.toLowerCase().trim()) &&
                  <span className="badge badge-gearpri" title="Took gear home this week">⭐ gear</span>}
              </>
            );
          })()}
          {amAdmin && player.priority && !player.isAdmin && <span className="badge badge-priority">priority</span>}
          {!player.isMainEntry && <span className="badge badge-plus">+1</span>}
        </span>
      </div>
    );
  };

  return (
    <div className="player-list">
      {/* Match 1 */}
      <div className="match-block">
        <div className="match-label match1">
          ⚽ Match 1
          <span className="match-count">{Math.min(total, MATCH1_MAX)} / 18</span>
          {copyBtn('m1', match1)}
        </div>
        {match1.map((p, i) => renderRow(p, i + 1))}
      </div>

      {/* Match 2 */}
      {(match2.length > 0 || total >= MATCH1_MAX) && (
        <div className="match-block">
          <div className={`match-label match2${match2State === 'off' ? ' cancelled' : match2State !== 'confirmed' ? ' unconfirmed' : ''}`}>
            {match2State === 'off' ? '🚫 Match 2 — NO GAME' : '⚽ Match 2'}
            {match2State === 'confirmed'
              ? <span className="match-count">{match2.length} / 18</span>
              : match2State === 'off'
                ? <span className="match-note">canceled — not enough players</span>
                : match2.length > 0
                  ? <span className="match-note">on hold · need {spotsNeeded} more · decides 9 PM</span>
                  : <span className="match-note">need {MATCH2_MIN_CONFIRM - MATCH1_MAX} players to unlock</span>}
            {match2State !== 'off' && copyBtn('m2', match2)}
          </div>
          {match2.map((p, i) => renderRow(p, MATCH1_MAX + i + 1))}
          {match2.length === 0 && (
            <div className="player-row empty-row">Waiting for more signups…</div>
          )}
        </div>
      )}

      {/* Bench */}
      {bench.length > 0 && (
        <div className="match-block">
          <div className="match-label bench">
            🪑 Bench
            <span className="match-count">{bench.length}</span>
          </div>
          {bench.map((p, i) => renderRow(p, MATCH2_MAX + i + 1))}
        </div>
      )}
    </div>
  );
}
