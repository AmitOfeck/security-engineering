import { containsPattern } from './events.service.js';

describe('containsPattern (D-85)', () => {
  it.each([
    ['ransomware', '%ransomware%'],
    ['5.1%', '%5.1\\%%'],
    ['svchost_update', '%svchost\\_update%'],
    ['\\Windows', '%\\\\Windows%'],
    ['%_\\', '%\\%\\_\\\\%'],
    ["' OR '1'='1", "%' OR '1'='1%"],
  ])('AC-21: %s → %s', (input, pattern) => {
    expect(containsPattern(input)).toBe(pattern);
  });
});
