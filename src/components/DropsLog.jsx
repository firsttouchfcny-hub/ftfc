import { formatTimeET } from '../utils/helpers';

// Who dropped out, newest first (Figma 3055:9097), in the roster's card and rows.
// Drops from the game opened a playing spot; drops from the bench changed
// nothing, so they stay in two groups (Cristian, 2026-12-22).
// The title follows the count: "3 Drops today". titleOne is for a single drop.
export default function DropsLog({ title, titleOne = title, drops }) {
  if (!drops?.length) return null;

  const sorted = [...drops].sort((a, b) => b.at - a.at);
  const groups = [
    { key: 'game', label: 'From the game', list: sorted.filter((d) => !d.fromBench) },
    { key: 'bench', label: 'From the bench', note: 'No game impact', list: sorted.filter((d) => d.fromBench) },
  ].filter((g) => g.list.length > 0);

  return (
    <div className="roster-card drops-log">
      <div className="match-block">
        <div className="match-header">
          <span className="match-title type-title-bold">
            {drops.length} {drops.length === 1 ? titleOne : title}
          </span>
        </div>
        <div className="drops-groups">
          {groups.map(({ key, label, note, list }) => (
            <div key={key} className="drops-group">
              <div className="drops-group-title">
                <span className="type-small-semibold">{label} - {list.length}</span>
                {note && <span className="drops-group-note type-caption-semibold">{note}</span>}
              </div>
              <div className="roster-rows">
                {list.map((d, i) => (
                  <div key={`${d.deviceId}-${d.at}-${i}`} className="player-row">
                    <span className="player-name-cell"><span className="player-name-text">{d.name}</span></span>
                    <span className="drops-time type-caption-semibold">{formatTimeET(d.at)}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
