import './TopNav.css';
import rulesIcon from '../assets/icons/rules.svg';
import gearIcon from '../assets/icons/gear.svg';
import backIcon from '../assets/icons/back.svg';
import warningIcon from '../assets/icons/nav-warning.svg';

// The bar at the top of every screen (Figma 3652:10656; with a back arrow,
// 2965:9339). It stays put while the page scrolls under a soft blur. The profile
// button in the frame arrives with the profile screen.
export default function TopNav({ screen, onOpen, onBack, gearAlert }) {
  return (
    <header className="top-nav">
      <div className="top-nav-blur" aria-hidden="true">
        {BLUR_LAYERS.map((style, i) => <div key={i} style={style} />)}
      </div>
      <div className="top-nav-bar">
        {screen === 'home' ? (
          <>
            <h1 className="top-nav-logo"><img src="/favicon.svg" width="44" height="44" alt="First Touch Futebol Club" /></h1>
            <nav className="top-nav-buttons">
              <NavButton icon={rulesIcon} label="Rules" onClick={() => onOpen('rules')} />
              <NavButton icon={gearIcon} label={gearAlert ? 'Gear: needs attention' : 'Gear'} alert={gearAlert} onClick={() => onOpen('gear')} />
            </nav>
          </>
        ) : (
          <NavButton icon={backIcon} label="Back" onClick={onBack} />
        )}
      </div>
    </header>
  );
}

function NavButton({ icon, label, alert, onClick }) {
  return (
    <button type="button" className="nav-btn" onClick={onClick} aria-label={label} title={label}>
      <img src={icon} alt="" />
      {alert && <img className="nav-btn-alert" src={warningIcon} alt="" />}
    </button>
  );
}

// The blur fades out instead of ending in a hard line: each layer blurs twice as
// much as the one below it, and only shows in its own overlapping band.
const LAYERS = 8;
const MAX_BLUR = 8;
const BLUR_LAYERS = Array.from({ length: LAYERS }, (_, i) => {
  const blur = `blur(${MAX_BLUR / 2 ** (LAYERS - 1 - i)}px)`;
  const band = 100 / LAYERS;
  const from = i * band;
  const mask = `linear-gradient(to top, transparent ${from}%, #000 ${from + band}%, #000 ${from + band * 2}%, transparent ${from + band * 3}%)`;
  return { backdropFilter: blur, WebkitBackdropFilter: blur, maskImage: mask, WebkitMaskImage: mask };
});
