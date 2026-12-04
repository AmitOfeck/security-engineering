import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

// Page folders never import each other; shared code lives in lib/ or shared/
// (D-111, D-117).
const fetchMessage = 'Call the API through src/lib/api (D-111); only src/lib/api/client.ts calls fetch.'

const pages = ['Events', 'Users', 'Login']
const pageBoundaries = pages.map((page) => ({
  files: [`src/pages/${page}/**/*.{ts,tsx}`],
  rules: {
    'no-restricted-imports': [
      'error',
      {
        patterns: pages
          .filter((other) => other !== page)
          .map((other) => ({
            group: [`@/pages/${other}/**`, `**/pages/${other}/**`, `../${other}/**`, `../../${other}/**`],
            message: 'A page folder never imports another page folder (D-111). Move shared code to src/lib or src/shared.',
          })),
      },
    ],
  },
}))

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    rules: {
      // frontend.md: no console output in committed code; it once leaked passwords (K8)
      'no-console': 'error',
      // Every request goes through src/api/client.ts, which adds the token,
      // checks the status and refreshes the session (D-111, K11).
      'no-restricted-globals': ['error', { name: 'fetch', message: fetchMessage }],
      'no-restricted-properties': [
        'error',
        { object: 'window', property: 'fetch', message: fetchMessage },
        { object: 'globalThis', property: 'fetch', message: fetchMessage },
        { object: 'self', property: 'fetch', message: fetchMessage },
      ],
    },
  },
  ...pageBoundaries,
  {
    // The client itself, and the test helper that replaces fetch.
    files: ['src/lib/api/client.ts', 'src/test/**'],
    rules: {
      'no-restricted-globals': 'off',
      'no-restricted-properties': 'off',
    },
  },
])
