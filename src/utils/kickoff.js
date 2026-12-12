import { getEasternNow, getSessionDate, addDaysToKey } from './helpers';

// Timing + GIF picks for the 2:59:45 PM ET kickoff card (components/KickoffGif.jsx).

const GIFS = [
  'https://media.giphy.com/media/9It0Gt4ZstO4fhQtqx/giphy-downsized.gif', // Messi, Inter Miami
  'https://media.giphy.com/media/3JUUj3vbays25kcEPt/giphy-downsized.gif', // MLS backflip
  'https://media.giphy.com/media/XBFnpNoX8785TV8aTs/giphy-downsized.gif', // NY Red Bulls
  'https://media.giphy.com/media/YagXo5RpPtztqkq1Zc/giphy.gif',            // Lamine Yamal
  'https://media.giphy.com/media/DXttdo2aX7MOrS70rH/giphy.gif',            // Mbappé
  'https://media.giphy.com/media/l3UcicwEsOOan1Q2c/giphy.gif',             // Man City
  'https://media.giphy.com/media/kQg7fQMvVD5Ha/giphy.gif',                 // Goal celebration
  'https://media.giphy.com/media/26FfdA5CncNXxQ6vm/giphy.gif',             // Neymar cumbia, Santos FC
];

// Hand-picked GIFs for specific roll-call days (ET date key) — beats the rotation.
const DATE_GIFS = {
  '2026-12-13': 'https://media.giphy.com/media/26FfdA5CncNXxQ6vm/giphy.gif', // first kickoff: Neymar dancing (Santos FC)
};

const START_SEC = 45;    // 2:59:45 PM ET
const END_HOUR_ET = 18;  // stays up until 6 PM ET

// Same GIF for everyone on a given day (hash of the date key).
export function gifFor(dateKey) {
  if (DATE_GIFS[dateKey]) return DATE_GIFS[dateKey];
  let h = 0;
  for (const c of dateKey) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return GIFS[h % GIFS.length];
}

// Where are we relative to kickoff? Returns null when not in the window,
// else { secsLeft } (0 = roll call just opened).
// The roll-call day the card is for: today during the real window, and the
// NEXT one otherwise (so ?kickoff=preview shows the upcoming GIF).
export function kickoffDateKey() {
  return addDaysToKey(getSessionDate(), -1);
}

export function kickoffState() {
  const et = getEasternNow();
  const rollCallDay = addDaysToKey(getSessionDate(), -1); // opens the day before the game
  if (et.dateKey !== rollCallDay) return null;
  if (et.hour === 14 && et.minute === 59 && et.second >= START_SEC) return { secsLeft: 60 - et.second };
  if (et.hour >= 15 && et.hour < END_HOUR_ET) return { secsLeft: 0 };
  return null;
}

// Close enough to kickoff to tick every second and preload the GIF?
export function nearKickoff() {
  const et = getEasternNow();
  return (et.hour === 14 && et.minute >= 58) || (et.hour === 15 && et.minute === 0);
}
