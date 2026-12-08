// The punycode package ships no types; we use only these two functions.
declare module 'punycode/punycode.js' {
  export function toASCII(input: string): string;
  export function toUnicode(input: string): string;
}
