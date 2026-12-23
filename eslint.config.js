import js from '@eslint/js'
import react from 'eslint-plugin-react'
import globals from 'globals'

export default [
  { ignores: ['release/**', 'dist/**', '.smoke*/**'] },
  js.configs.recommended,
  {
    files: ['**/*.{js,cjs,jsx}'],
    plugins: { react },
    languageOptions: { globals: globals.node, parserOptions: { ecmaFeatures: { jsx: true } } },
    rules: {
      'react/jsx-uses-vars': 'error',
      'no-ternary': 'error',
      'no-restricted-syntax': ['error', 'Identifier[name=/^use(Effect|LayoutEffect)$/]'],
    },
  },
  {
    files: ['src/**', 'electron/form/**', 'electron/monitor.cjs'],
    languageOptions: { globals: globals.browser },
  },
]
