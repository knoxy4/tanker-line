import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import tseslint from 'typescript-eslint';

/** src/core must stay pure and deterministic: no renderer, no UI, no DOM, no wall clock, no Math.random. */
export const coreBoundary = {
  files: ['src/core/**/*.ts'],
  rules: {
    'no-restricted-imports': [
      'error',
      {
        paths: [
          { name: 'pixi.js', message: 'src/core is renderer-free. Read core state from src/render instead.' },
          { name: 'react', message: 'src/core is UI-free.' },
          { name: 'react-dom', message: 'src/core is UI-free.' },
          { name: 'zustand', message: 'src/core is UI-free. HUD state is pushed from src/app/loop.ts.' },
        ],
        patterns: [
          { group: ['pixi.js/*', 'react/*', 'react-dom/*', 'zustand/*', '@pixi/*'], message: 'src/core is renderer- and UI-free.' },
          { group: ['**/render', '**/render/**', '**/ui', '**/ui/**', '**/app', '**/app/**'], message: 'src/core may not depend on render/ui/app.' },
        ],
      },
    ],
    'no-restricted-properties': [
      'error',
      { object: 'Math', property: 'random', message: 'Use the seeded RNG in src/core/rng.ts.' },
      { object: 'Date', property: 'now', message: 'Core time is sim time. No wall clock.' },
      { object: 'performance', property: 'now', message: 'Core time is sim time. No wall clock.' },
    ],
    'no-restricted-globals': [
      'error',
      { name: 'window', message: 'No DOM in src/core.' },
      { name: 'document', message: 'No DOM in src/core.' },
      { name: 'requestAnimationFrame', message: 'The loop lives in src/app.' },
    ],
  },
};

export default tseslint.config(
  { ignores: ['dist', 'out', 'coverage', 'node_modules'] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      ecmaVersion: 2022,
      globals: { ...globals.browser },
    },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
    },
  },
  {
    files: ['tools/**/*.ts', 'tests/**/*.ts', '*.config.{js,ts}'],
    languageOptions: { globals: { ...globals.node } },
  },
  coreBoundary,
);
