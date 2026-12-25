import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import { defineConfig, globalIgnores } from 'eslint/config';

export default defineConfig([
  js.configs.recommended,
  ...tseslint.configs.recommended,
  globalIgnores(['dist/**', 'coverage/**']),
  {
    files: ['**/*.{js,mjs,cjs}'],
    languageOptions: { globals: globals.node },
  },
  {
    files: [
      'src/**/*.{js,jsx,ts,tsx}',
      'tests/**/*.{js,jsx,ts,tsx}',
      'scripts/**/*.{js,jsx,ts,tsx}',
    ],
    rules: {
      'no-useless-escape': 'off',
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@cv/web', '@cv/web/**', '../../frontend/**'],
              message: 'The API app must not import frontend code.',
            },
          ],
        },
      ],
    },
  },
]);
