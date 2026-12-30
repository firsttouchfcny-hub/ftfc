// The game date in words, for the top of the main page.

// "1st", "2nd", "3rd", "4th", "11th", "22nd"
export function ordinal(n) {
  const v = n % 100;
  const s = ['th', 'st', 'nd', 'rd'];
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
}

// '2027-01-11' → { weekday: 'Monday', date: 'January 11th, 2027' }
export function gameDateLines(dateKey) {
  const d = new Date(dateKey + 'T12:00:00Z'); // noon avoids DST edge cases
  const part = (opts) => d.toLocaleDateString('en-US', { timeZone: 'UTC', ...opts });
  return {
    weekday: part({ weekday: 'long' }),
    date: `${part({ month: 'long' })} ${ordinal(d.getUTCDate())}, ${d.getUTCFullYear()}`,
  };
}

export const FIELD_MAP_URL = 'https://www.google.com/maps/search/?api=1&query=McCarren+Park+Track%2C+776+Lorimer+St%2C+Brooklyn%2C+NY+11222';
