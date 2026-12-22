import { useState } from 'react';
import {
  buildFlatList, getMatch2State,
  MATCH1_MAX, MATCH2_MAX, MATCH2_MIN_CONFIRM,
} from '../utils/helpers';
import { gearIcon } from '../utils/gear';
import copyIcon from '../assets/icons/copy.svg';
import onHoldIcon from '../assets/icons/match2-on-hold.svg';
import noGameIcon from '../assets/icons/match2-no-game.svg';

// Placeholder name widths, varied so the loading rows read as names.
const SKELETON_WIDTHS = ['62%', '48%', '71%', '55%', '66%', '44%'];

// The line between Match 1 and Match 2 (Figma "Vector divider" 4328:11305): 20
// hand-drawn pieces, pieces 01–20 left to right. Each keeps its drawn size; the
// spare width goes into the spaces between them (9px at Figma's 342px, a little
// more on a wider card), never into stretching the dashes (Cristian, 2026-12-21).
const DIVIDER_SRC = Object.entries(
  import.meta.glob('../assets/divider/piece-*.svg', { eager: true, import: 'default' }),
).sort(([a], [b]) => a.localeCompare(b)).map(([, src]) => src);
const DIVIDER_TURNED = DIVIDER_SRC.length - 1; // the last mark is drawn turned a quarter left

function MatchDivider() {
  return (
    <div className="match-divider" role="separator">
      {DIVIDER_SRC.map((src, i) => (i === DIVIDER_TURNED ? (
        <span key={i} className="match-divider-turned"><img src={src} alt="" /></span>
      ) : (
        <img key={i} src={src} alt="" />
      )))}
    </div>
  );
}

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
    // Still loading: placeholder rows in the card's shape, so the list
    // arriving doesn't shift the page.
    if (!loaded) {
      return (
        <div className="player-list">
          <div className="roster-card" role="status" aria-busy="true" aria-label="Loading the roster">
            <div className="match-block">
              <div className="match-header">
                <div className="match-heading"><span className="match-title type-title-bold">Match 1</span></div>
              </div>
              <div className="roster-rows">
                {SKELETON_WIDTHS.map((w, i) => (
                  <div key={i} className="player-row">
                    <span className="player-pos"><span className="skeleton" style={{ width: 14, height: 12 }} /></span>
                    <span className="skeleton" style={{ width: w, height: 14 }} />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      );
    }
    return (
      <div className="list-empty">
        {isOpen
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

  // Round icon button (Figma "Icon Button" 2754:3164) at the right of the
  // header. "Copied" shows beside it for 2s, and is announced to screen readers.
  const copyBtn = (key, label, list) => list.length > 0 && (
    <span className="copy-names">
      <span className="copy-names-done" aria-live="polite">{copied === key ? 'Copied' : ''}</span>
      <button
        type="button"
        className="icon-btn"
        onClick={() => copyNames(key, list)}
        aria-label={`Copy ${label} names`}
        title="Copy names, one per line"
      >
        <img src={copyIcon} alt="" width="16" height="16" />
      </button>
    </span>
  );

  // Section header (Figma 2965:3772 / 2965:3802 / 2965:3311): a title, an
  // optional icon and second line for Match 2 on hold or off, and Copy.
  const header = ({ title, count, icon, note, copy }) => (
    <div className={`match-header${icon ? ' has-icon' : ''}`}>
      {icon && <img className="match-icon" src={icon} alt="" width="24" height="24" />}
      <div className="match-heading">
        <span className="match-title type-title-bold">
          {title}
          {count != null && <span className="match-count">{count}</span>}
        </span>
        {note && <span className="match-note">{note}</span>}
      </div>
      {copy}
    </div>
  );

  const renderRow = (player, position) => {
    const isOwn =
      player.deviceId === deviceId ||
      (player.isMainEntry && player.name.toLowerCase() === playerName?.toLowerCase());

    // A +1 row carries its host's name; the badge says which guest it is.
    // (Its own name, e.g. "Ana Souza +1", is what Copy puts in the draft.)
    const host = player.isMainEntry ? null : players.find((p) => p.id === player.parentId);
    const name = host ? host.name : player.name;
    const guestLabel = (host && player.name.slice(host.name.length).trim()) || '+1';

    // Match the gear role by stable uid first (so a renamed row keeps its
    // badge), falling back to the name key for rows without a uid.
    const r = player.isMainEntry
      ? (roles[player.uid] || roles[player.name?.toLowerCase().trim()])
      : null;
    const bring = r?.bring || [];
    const take = r?.take || [];
    const badges = [
      ...bring.map((t) => <span key={`b${t}`} className="badge badge-bring">Bringing {gearIcon(t)}</span>),
      ...take.map((t) => <span key={`t${t}`} className="badge badge-take">Take home {gearIcon(t)}</span>),
      player.isAdmin && <span key="admin" className="badge badge-admin">Admin</span>,
      !bring.length && !take.length && !player.isAdmin &&
        gearPri.has(player.name?.toLowerCase().trim()) &&
        <span key="gearpri" className="badge badge-gearpri" title="Took gear home this week">Gear ⭐</span>,
      amAdmin && player.priority && !player.isAdmin &&
        <span key="priority" className="badge badge-priority">Priority</span>,
    ].filter(Boolean);

    return (
      <div key={player.id} className="player-row">
        <span className="player-pos">{position}</span>
        <span className="player-name-cell">
          <span className="player-name-text">{name}</span>
          {/* You're marked like a +1: a tag by your name (Cristian, 2026-12-21) */}
          {isOwn && <span className="badge badge-you">You</span>}
          {!player.isMainEntry && <span className="badge badge-plus">{guestLabel}</span>}
        </span>
        {badges.length > 0 && <span className="player-badges">{badges}</span>}
      </div>
    );
  };

  const playersNeeded = `${spotsNeeded} more ${spotsNeeded === 1 ? 'player' : 'players'} needed by 9 PM for a second match`;

  return (
    <div className="player-list">
      {/* Match 1 and Match 2 share one card */}
      <div className="roster-card">
        <div className="match-block">
          {header({ title: 'Match 1', count: `${Math.min(total, MATCH1_MAX)} / 18`, copy: copyBtn('m1', 'Match 1', match1) })}
          <div className="roster-rows">
            {match1.map((p, i) => renderRow(p, i + 1))}
          </div>
        </div>

        {(match2.length > 0 || total >= MATCH1_MAX) && (
          <>
            <MatchDivider />
            <div className="match-block">
              {match2State === 'confirmed'
                ? header({ title: 'Match 2', count: `${match2.length} / 18`, copy: copyBtn('m2', 'Match 2', match2) })
                : match2State === 'off'
                  ? header({ title: 'Match 2 — NO GAME', icon: noGameIcon, note: 'We didn’t reach enough players' })
                  : header({ title: 'Match 2 on hold', icon: onHoldIcon, note: playersNeeded, copy: copyBtn('m2', 'Match 2', match2) })}
              {/* Faded until Match 2 is confirmed */}
              <div className={`roster-rows${match2State !== 'confirmed' ? ' dimmed' : ''}`}>
                {match2.map((p, i) => renderRow(p, MATCH1_MAX + i + 1))}
                {match2.length === 0 && (
                  <div className="player-row empty-row">Waiting for more signups…</div>
                )}
              </div>
            </div>
          </>
        )}
      </div>

      {/* Bench: its own card */}
      {bench.length > 0 && (
        <div className="roster-card">
          <div className="match-block">
            {header({ title: 'Bench', count: bench.length })}
            <div className="roster-rows">
              {bench.map((p, i) => renderRow(p, MATCH2_MAX + i + 1))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
