import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import './screen.css';

// Which screen is showing: 'home', or one with its own address: #rules, #gear.
// Addresses use the # part, so the page never reloads and ?invite= links
// (utils/invites.js) are left alone. The phone's own back button works too.
const SCREENS = ['rules', 'gear'];

export const screenFromHash = (hash) => SCREENS.find((s) => hash === `#${s}`) || 'home';

// Switch screens with a slide: 'open' comes in from the right, 'back' goes out to
// it (screen.css). The browser moves pictures of the two pages, so the layout and
// each page's scroll are never disturbed. Browsers without it switch at once.
function slide(direction, update) {
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!document.startViewTransition || still) { update(); return; }
  if (direction === 'open') { runSlide(direction, update); return; }
  // Both pages are the same color, so moving words would look like they float over
  // the main page. They fade out first, and an empty page slides away.
  const words = document.querySelector('.screen-content')?.animate({ opacity: 0 }, { duration: 120, easing: 'ease-out', fill: 'forwards' });
  // Wait for the fade itself, not a timer: a slow phone may draw it late.
  const go = () => runSlide(direction, () => { update(); words?.cancel(); });
  if (words) words.finished.then(go, go); else go();
}

function runSlide(direction, update) {
  const root = document.documentElement;
  root.dataset.slide = direction;
  const run = document.startViewTransition(() => flushSync(update));
  runSlide.latest = run;
  const done = () => { if (runSlide.latest === run) delete root.dataset.slide; };
  run.finished.then(done, done);
}

const current = () => screenFromHash(window.location.hash);

export function useScreen() {
  const [screen, setScreen] = useState(current);
  // A slide switches the page a moment after the tap, so read the address then:
  // you may already have gone back.
  const show = useCallback(() => setScreen(current()), []);
  const homeScroll = useRef(0);
  const arrowTapped = useRef(false);

  // We place the scroll ourselves (below); the browser's own guess would fight it.
  useEffect(() => { window.history.scrollRestoration = 'manual'; }, []);

  useEffect(() => {
    const sync = () => {
      // Only our own arrow slides: on iPhone, swiping back already moves the page.
      if (arrowTapped.current) { arrowTapped.current = false; slide('back', show); } else show();
    };
    // popstate alone: a hashchange listener would switch the page a second time,
    // before Safari has taken its picture of the old one for the slide.
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, [show]);

  // Open a screen at its top; come back to where you were on the main page.
  useLayoutEffect(() => { window.scrollTo(0, screen === 'home' ? homeScroll.current : 0); }, [screen]);

  const open = useCallback((name) => {
    homeScroll.current = window.scrollY;
    window.history.pushState({ fromHome: true }, '', `#${name}`);
    slide('open', show);
  }, [show]);

  const back = useCallback(() => {
    if (current() === 'home') return; // already on the way (a second tap)
    if (window.history.state?.fromHome) { arrowTapped.current = true; window.history.back(); return; }
    // Opened straight on this screen (a link, or a reload): no page of ours to go back to.
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    slide('back', show);
  }, [show]);

  return { screen, open, back };
}
