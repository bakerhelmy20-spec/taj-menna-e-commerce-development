import { defineConfig, globalIgnores } from 'eslint/config'
import nextVitals from 'eslint-config-next/core-web-vitals'
import nextTypeScript from 'eslint-config-next/typescript'

export default defineConfig([
  ...nextVitals,
  ...nextTypeScript,
  globalIgnores([
    '.next/**',
    'coverage/**',
    'node_modules/**',
    'cypress/videos/**',
    'cypress/screenshots/**',
  ]),
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'warn',
    },
  },
])
