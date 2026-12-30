import { describe, it, expect } from 'vitest';
import { ordinal, gameDateLines } from './gameDate.js';

describe('game date', () => {
  it('writes ordinals, teens included', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 30].map(ordinal)).toEqual(
      ['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '23rd', '30th']);
  });
  it('splits the date over two lines', () => {
    expect(gameDateLines('2027-01-11')).toEqual({ weekday: 'Monday', date: 'January 11th, 2027' });
  });
});
