import js from '@eslint/js'
import ts from 'typescript-eslint'
import globals from 'globals'

export default [
  js.configs.recommended,
  ...ts.configs.recommended,
  // The functions that were above the limit when it was set are counted in eslint-suppressions.json.
  // Do not add to them: split the function instead. After simplifying one, run `npm run lint:prune`.
  {rules: {complexity: ['error', 20]}},
  {files: ["src/method/**/*.ts"], rules: {"@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", ignoreRestSiblings: true }] }},
  {files: ['examples/**/*.{js,ts}'], languageOptions: {globals: globals.browser}},
  {files: ['layout/*.js'], languageOptions: {globals: globals.browser}},
  {files: ['benchmarks/*.js', 'bin/*.js', 'tools/*.js'], languageOptions: {globals: globals.node}},
  // The fast calculation runs in Node.js and in a browser. Its tests and measurements run in Node.js alone.
  {files: ['fast/**/*.js'], languageOptions: {globals: globals['shared-node-browser']}},
  {files: ['fast/**/test/*.js', 'fast/**/*.mjs'], languageOptions: {globals: globals.node},
    rules: {'@typescript-eslint/no-unused-vars': ['error', {varsIgnorePattern: '^_'}]}}
]
