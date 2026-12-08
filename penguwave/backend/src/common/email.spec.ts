import { normalizeEmail } from './email.js';

describe('normalizeEmail (D-139)', () => {
  it('AC-1: folds fullwidth letters into plain ASCII', () => {
    expect(normalizeEmail('ＡＮＡＬＹＳＴ@penguwave.io')).toBe('analyst@penguwave.io');
    expect(normalizeEmail('ａnalyst@penguwave.io')).toBe('analyst@penguwave.io');
  });

  it('AC-1: trims and lowercases', () => {
    expect(normalizeEmail(' Analyst@PenguWave.io ')).toBe('analyst@penguwave.io');
  });

  it('AC-1: leaves a normal email unchanged', () => {
    expect(normalizeEmail('analyst@penguwave.io')).toBe('analyst@penguwave.io');
  });

  it('AC-1: does not merge a Cyrillic look-alike (known limitation)', () => {
    expect(normalizeEmail('аnalyst@penguwave.io')).not.toBe('analyst@penguwave.io');
  });
});
