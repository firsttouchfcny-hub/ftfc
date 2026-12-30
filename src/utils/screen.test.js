import { describe, it, expect } from 'vitest';
import { screenFromHash } from './screen.js';

describe('screenFromHash', () => {
  it('knows its screens and sends anything else home', () => {
    expect(['#rules', '#gear', '', '#', '#nope'].map(screenFromHash)).toEqual(['rules', 'gear', 'home', 'home', 'home']);
  });
});
