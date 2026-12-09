// A small subset of Unicode's confusables.txt (UTS #39, https://www.unicode.org/Public/security/latest/confusables.txt):
// lowercase Cyrillic, Greek and Latin letters that render like basic Latin letters, plus the digit swaps
// 0/o and 1/l common in typosquats. Each entry maps the lookalike to its Latin prototype (D-22).
// NFKC already folds full-width and other compatibility forms before this table is used.
export const CONFUSABLES: Readonly<Record<string, string>> = {
  // Cyrillic
  '\u0430': 'a', '\u0435': 'e', '\u043e': 'o', '\u0440': 'p', '\u0441': 'c', '\u0443': 'y',
  '\u0445': 'x', '\u0456': 'i', '\u0458': 'j', '\u0455': 's', '\u04bb': 'h', '\u0501': 'd',
  '\u051b': 'q', '\u051d': 'w', '\u04cf': 'l', '\u0475': 'v', '\u043a': 'k',
  // Greek
  '\u03b1': 'a', '\u03bf': 'o', '\u03c1': 'p', '\u03bd': 'v', '\u03b9': 'i', '\u03ba': 'k',
  '\u03c7': 'x', '\u03c5': 'u', '\u03b7': 'n',
  // Latin lookalikes
  '\u0131': 'i', '\u0269': 'i', '\u0251': 'a', '\u0261': 'g', '\u0280': 'r',
  // Digits used as letters
  '0': 'o', '1': 'l',
};

/** Letter pairs that read as one letter. */
export const MULTI_CHAR: readonly [string, string][] = [
  ['rn', 'm'],
  ['vv', 'w'],
];
