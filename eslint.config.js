import eslint from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['coverage/**', 'dist/**', 'out/**', 'node_modules/**', '*.js'] },
  eslint.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  { ...tseslint.configs.disableTypeChecked, files: ['scripts/**/*.mjs'] },
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      '@typescript-eslint/no-non-null-assertion': 'error',
    },
  },
);
