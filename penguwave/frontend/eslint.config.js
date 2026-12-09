import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

// Page folders never import each other; shared code lives in lib/ or shared/
//.
const fetchMessage = 'Call the API through src/lib/api; only src/lib/api/client.ts calls fetch.'

// Import rules that hold everywhere. Repeated in every override
// below, because a later no-restricted-imports entry replaces an earlier one.
const importPatterns = [
  { group: ['../../*'], message: 'Import through @/ instead of climbing folders.' },
  {
    group: ['@/shared/components/*/*'],
    message: 'Import a shared component from its folder, e.g. @/shared/components/button.',
  },
  { group: ['@/lib/auth/*'], message: 'Import auth from @/lib/auth.' },
  {
    group: ['@/shared/components/loading-state'],
    message: 'Render a query through QueryBoundary, which shows the loading state.',
  },
]

// The shared components build on each other, LoadingState included.
const sharedComponentPatterns = importPatterns.filter(
  (p) => !p.group.includes('@/shared/components/loading-state'),
)

const pages = ['Events', 'Users', 'Login']
const pageBoundaries = pages.map((page) => ({
  files: [`src/pages/${page}/**/*.{ts,tsx}`],
  rules: {
    'no-restricted-imports': [
      'error',
      {
        patterns: [
          ...importPatterns,
          ...pages
            .filter((other) => other !== page)
            .map((other) => ({
              group: [`@/pages/${other}/**`, `**/pages/${other}/**`, `../${other}/**`],
              message: 'A page folder never imports another page folder. Move shared code to src/lib or src/shared.',
            })),
        ],
      },
    ],
  },
}))

// A component's props are a named interface, never an inline type.
// Repeated in every no-restricted-syntax list, which replaces earlier ones.
const componentPropsRule = {
  selector: 'VariableDeclarator[id.name=/^[A-Z]/] > ArrowFunctionExpression > ObjectPattern > TSTypeAnnotation > TSTypeLiteral',
  message: 'Name the props: interface <Component>Props.',
}

// Markup only the shared components write.
const sharedMarkupRules = [
  {
    selector: 'JSXOpeningElement[name.name=/^(table|thead|tbody|tr|th|td)$/]',
    message: 'Use DataTable with a columns file instead of table markup.',
  },
  {
    selector: 'JSXOpeningElement[name.name=/^(dl|dt|dd)$/]',
    message: 'Use DetailList with a fields file instead of description-list markup.',
  },
  {
    selector: 'JSXOpeningElement[name.name="h1"]',
    message: 'Render the page title through PageHeader.',
  },
  {
    selector: 'JSXOpeningElement[name.name="form"]',
    message: 'Use Form, which lays out the fields and shows the submit error.',
  },
  {
    selector: 'JSXAttribute[name.name="role"][value.value="alert"]',
    message: 'Show an error through Form, ErrorState or a toast.',
  },
  {
    selector: 'JSXOpeningElement[name.name="option"]',
    message: 'Pass options to Select, built from the shared lists with labels from constants.ts.',
  },
  {
    selector: 'JSXOpeningElement[name.name="ErrorState"] > JSXAttribute[name.name="onRetry"]',
    message: 'Retry a query through QueryBoundary; ErrorState alone is for mutations and fixed messages.',
  },
]

// Props whose string value users read.
const textProps = 'title|label|description|placeholder|caption|message|notFoundMessage|confirmLabel|hint|aria-label|alt'

// Object keys whose string value users read: columns, fields, toasts, dialogs.
const textPropertyRule = {
  selector: 'Property[key.name=/^(header|label|text|title|message|confirmLabel|description)$/] > Literal',
  message: 'Move this text to the page constants.ts.',
}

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
      'no-restricted-imports': ['error', { patterns: importPatterns }],
      // Components, hooks and helpers are const arrow functions.
      'func-style': ['error', 'expression'],
      'no-restricted-syntax': ['error', componentPropsRule],
      // frontend.md: no console output in committed code; it once leaked passwords
      'no-console': 'error',
      // Every request goes through src/api/client.ts, which adds the token,
      // checks the status and refreshes the session.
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
    files: ['src/shared/components/**/*.{ts,tsx}'],
    rules: { 'no-restricted-imports': ['error', { patterns: sharedComponentPatterns }] },
  },
  {
    // Tables come from DataTable, selects from Select, detail
    // lists from DetailList, page titles from PageHeader and
    // forms and their errors from Form;
    // only the shared components write that markup.
    files: ['src/**/*.tsx'],
    ignores: ['src/shared/components/**'],
    rules: {
      'no-restricted-syntax': ['error', componentPropsRule, ...sharedMarkupRules],
    },
  },
  {
    // User-facing text lives in the page's constants.ts: no letters in
    // JSX text, and no string literal for a prop or field that users read.
    files: ['src/pages/**/*.tsx', 'src/app/**/*.tsx'],
    ignores: ['**/tests/**'],
    rules: {
      'no-restricted-syntax': [
        'error',
        componentPropsRule,
        ...sharedMarkupRules,
        {
          selector: 'JSXText[value=/[A-Za-z]/]',
          message: 'Move this text to the page constants.ts.',
        },
        {
          selector: `JSXAttribute[name.name=/^(${textProps})$/] > Literal`,
          message: 'Move this text to the page constants.ts.',
        },
        ...['', 'ConditionalExpression > ', 'LogicalExpression > '].map((via) => ({
          selector: `:matches(JSXElement, JSXFragment) > JSXExpressionContainer > ${via}Literal[value=/[A-Za-z]/]`,
          message: 'Move this text to the page constants.ts.',
        })),
        textPropertyRule,
      ],
    },
  },
  {
    // Hooks and helpers set toast and dialog text through the same keys.
    files: ['src/pages/**/*.ts', 'src/app/**/*.ts'],
    ignores: ['**/tests/**', '**/constants.ts'],
    rules: { 'no-restricted-syntax': ['error', componentPropsRule, textPropertyRule] },
  },
  {
    // The client reads the token directly: going through the auth barrel would
    // be an import cycle, because lib/auth/authApi imports the client.
    files: ['src/lib/api/client.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: importPatterns.filter((p) => !p.group.includes('@/lib/auth/*')) },
      ],
    },
  },
  {
    // The client itself, and the test helper that replaces fetch.
    files: ['src/lib/api/client.ts', 'src/test/**'],
    rules: {
      'no-restricted-globals': 'off',
      'no-restricted-properties': 'off',
    },
  },
])
