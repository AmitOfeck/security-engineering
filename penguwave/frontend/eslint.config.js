import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

// Feature folders never import each other; shared code lives in api/, auth/,
// components/ui/ or lib/ (D-111).
const fetchMessage = 'Call the API through src/api (D-111); only src/api/client.ts calls fetch.'

const features = ['events', 'users']
const featureBoundaries = features.map((feature) => ({
  files: [`src/features/${feature}/**/*.{ts,tsx}`],
  rules: {
    'no-restricted-imports': [
      'error',
      {
        patterns: features
          .filter((other) => other !== feature)
          .map((other) => ({
            group: [`**/features/${other}/**`, `../${other}/**`, `../../${other}/**`],
            message: 'A feature never imports another feature (D-111). Move shared code to src/lib, src/api or src/components/ui.',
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
  ...featureBoundaries,
  {
    // The client itself, and the test helper that replaces fetch.
    files: ['src/api/client.ts', 'src/test/**'],
    rules: {
      'no-restricted-globals': 'off',
      'no-restricted-properties': 'off',
    },
  },
])
