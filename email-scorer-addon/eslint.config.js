// Lint rules enforce the add-on standard (agent-os/standards/addon-code.md).
import js from '@eslint/js';
import tseslint from 'typescript-eslint';

const forbidden = (name, message) => ({ selector: `Identifier[name='${name}']`, message });

// Attachment contents are never parsed or sent, and nothing from the email is clickable (D-1, D-3, D-28).
const always = [
  forbidden('getBytes', 'Attachment contents are never parsed or sent (D-30).'),
  forbidden('getDataAsString', 'Attachment contents are never parsed or sent (D-30).'),
  forbidden('copyBlob', 'Attachment contents are never parsed or sent (D-30).'),
  forbidden('getBlob', 'Attachment contents are never parsed or sent (D-30).'),
  forbidden('setOpenLink', 'Nothing from the email is clickable (D-28).'),
];
const storage = [
  forbidden('PropertiesService', 'Only src/storage/ touches storage (D-40).'),
  forbidden('LockService', 'Only src/storage/ takes the user lock (D-40).'),
];
// Spec 2: outbound calls and the lookup cache only in the network adapter (D-44, D-45).
const network = [
  forbidden('UrlFetchApp', 'Outbound calls only in src/net/ (D-44).'),
  forbidden('CacheService', 'The lookup cache only in src/net/ (D-45).'),
];

export default tseslint.config(
  { ignores: ['dist/', 'node_modules/', 'coverage/'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['src/**/*.ts'],
    rules: { 'no-restricted-syntax': ['error', ...always, ...storage, ...network] },
  },
  {
    // Spec 3: only the storage adapter touches UserProperties and the user lock (D-40).
    files: ['src/storage/**/*.ts'],
    rules: {
      'no-restricted-syntax': ['error', ...always, ...network],
      'no-restricted-globals': ['error', 'GmailApp', 'CardService', 'console', 'Logger'],
    },
  },
  {
    // Spec 2: only the network adapter calls UrlFetchApp and CacheService (D-44, D-45).
    files: ['src/net/**/*.ts'],
    rules: {
      'no-restricted-syntax': ['error', ...always, ...storage],
      'no-restricted-globals': ['error', 'GmailApp', 'CardService', 'console', 'Logger'],
    },
  },
  {
    // Only the adapter touches GmailApp, only render touches CardService, only main logs (D-19).
    files: ['src/core/**/*.ts'],
    rules: {
      'no-restricted-globals': ['error', 'GmailApp', 'CardService', 'console', 'Logger', 'Session'],
    },
  },
  {
    files: ['src/card/**/*.ts'],
    rules: { 'no-restricted-globals': ['error', 'GmailApp', 'console', 'Logger'] },
  },
  {
    files: ['src/gmail/**/*.ts'],
    rules: { 'no-restricted-globals': ['error', 'CardService', 'console', 'Logger'] },
  },
  {
    files: ['*.mjs', '*.js', 'eval/*.mjs'],
    languageOptions: { globals: { console: 'readonly', process: 'readonly' } },
  },
);
