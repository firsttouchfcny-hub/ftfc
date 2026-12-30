import { useState, useEffect, useRef } from 'react';
import { kickoffState, nearKickoff, gifFor, kickoffDateKey } from '../utils/kickoff';

// The old WhatsApp ritual, brought back: at 2:59:45 PM ET on roll-call days a
// soccer GIF appears just above the In button with a 15-second countdown, flips
// to "Roll call is OPEN" at 3:00, and stays until 6 PM ET. Everyone sees the
// same GIF that day. Preview any time with ?kickoff=preview in the URL.

export default function KickoffGif() {
  const [state, setState] = useState(null);
  const [dismissed, setDismissed] = useState(false);
  const [preload, setPreload] = useState(false);
  const previewStart = useRef(null);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('kickoff') === 'preview') {
      previewStart.current = Date.now();
    }
    let id;
    const tick = () => {
      if (previewStart.current) {
        const left = 15 - Math.floor((Date.now() - previewStart.current) / 1000);
        setState({ secsLeft: Math.max(left, 0) });
      } else {
        setState(kickoffState());
        setPreload(nearKickoff());
      }
      // Tick every second near kickoff; otherwise a lazy 20s check.
      const fast = previewStart.current || nearKickoff();
      id = setTimeout(tick, fast ? 1000 - (Date.now() % 1000) + 20 : 20000);
    };
    tick();
    const onWake = () => { clearTimeout(id); tick(); };
    document.addEventListener('visibilitychange', onWake);
    return () => { clearTimeout(id); document.removeEventListener('visibilitychange', onWake); };
  }, []);

  const gif = gifFor(kickoffDateKey());

  if (!state || dismissed) {
    // Warm the cache a minute or two early so the GIF appears instantly.
    return preload ? <img src={gif} alt="" style={{ display: 'none' }} /> : null;
  }

  const open = state.secsLeft === 0;
  return (
    <div
      className={`kickoff-card${open ? ' is-open' : ''}`}
      aria-live="polite"
      // Pop in once, not again each time you come back from Rules or Gear.
      onAnimationEnd={(e) => { if (e.target === e.currentTarget) e.currentTarget.style.animation = 'none'; }}
    >
      <button type="button" className="kickoff-close" onClick={() => setDismissed(true)} aria-label="Hide">×</button>
      <img className="kickoff-gif" src={gif} alt="Soccer celebration" />
      {open ? (
        <div className="kickoff-open">⚽ Roll call is OPEN!</div>
      ) : (
        <div className="kickoff-countdown">
          Roll call opens in <span className="kickoff-count">{state.secsLeft}</span>
        </div>
      )}
    </div>
  );
}
