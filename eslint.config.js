import js from '@eslint/js'
import ts from 'typescript-eslint'
import globals from 'globals'

export default [
  js.configs.recommended,
  ...ts.configs.recommended,
  {files: ["src/method/**/*.ts"], rules: {"@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", ignoreRestSiblings: true }] }},
  {files: ['examples/**/*.{js,ts}'], languageOptions: {globals: globals.browser}},
  {files: ['layout/*.js'], languageOptions: {globals: globals.browser}},
  {files: ['benchmarks/*.js', 'bin/*.js'], languageOptions: {globals: globals.node}}
]
