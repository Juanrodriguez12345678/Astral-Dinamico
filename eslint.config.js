import js from '@eslint/js'
import reactHooks from 'eslint-plugin-react-hooks'
import globals from 'globals'
import tseslint from 'typescript-eslint'

export default tseslint.config(
  { ignores: ['**/dist', 'dist-prueba', 'playwright-report', 'test-results'] },
  js.configs.recommended,
  tseslint.configs.recommended,
  reactHooks.configs.flat.recommended,
  { files: ['scripts/**'], languageOptions: { globals: globals.node } },
  {
    // El cálculo es puro: ni React ni DOM.
    files: ['src/core/**'],
    rules: {
      'no-restricted-imports': ['error', { patterns: ['react', 'react/*', 'react-dom', 'react-dom/*'] }],
      'no-restricted-globals': ['error', ...Object.keys(globals.browser).filter((g) => !(g in globals.node))],
    },
  },
)
