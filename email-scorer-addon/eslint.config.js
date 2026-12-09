// Lint rules enforce the add-on standard (agent-os/standards/addon-code.md).
import js from '@eslint/js';
import tseslint from 'typescript-eslint';

const forbidden = (name, message) => ({ selector: `Identifier[name='${name}']`, message });

// The add-on never opens links or attachments (D-1, D-3, spec 1 AC-22, AC-25).
const always = [
  forbidden('UrlFetchApp', 'No outbound calls in spec 1.'),
  forbidden('getBytes', 'Attachment bytes are never read.'),
  forbidden('getDataAsString', 'Attachment bytes are never read.'),
  forbidden('copyBlob', 'Attachment bytes are never read.'),
  forbidden('getBlob', 'Attachment bytes are never read.'),
  forbidden('setOpenLink', 'Nothing from the email is clickable (D-28).'),
];
const storage = [
  forbidden('PropertiesService', 'Only src/storage/ touches storage (D-40).'),
  forbidden('LockService', 'Only src/storage/ takes the user lock (D-40).'),
];

export default tseslint.config(
  { ignores: ['dist/', 'node_modules/', 'coverage/'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['src/**/*.ts'],
    rules: { 'no-restricted-syntax': ['error', ...always, ...storage] },
  },
  {
    // Spec 3: only the storage adapter touches UserProperties and the user lock (D-40).
    files: ['src/storage/**/*.ts'],
    rules: {
      'no-restricted-syntax': ['error', ...always],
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
    files: ['*.mjs', '*.js'],
    languageOptions: { globals: { console: 'readonly', process: 'readonly' } },
  },
);
