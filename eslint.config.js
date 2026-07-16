'use strict';

const expoConfig = require('eslint-config-expo/flat');
const localRules = require('./eslint-rules');

module.exports = [
  {
    // supabase/functions/** are Deno Edge Functions (Session 8) — a
    // separate runtime/toolchain (deno lint, not eslint) with globals
    // and import conventions this config doesn't understand. Excluded
    // here, not deleted: they're still reviewed by hand and syntax
    // checked via the TypeScript parser — see REVIEW_SHEET_S8.md.
    ignores: ['node_modules/**', '.expo/**', 'dist/**', 'build/**', 'eslint-rules/**', 'supabase/functions/**'],
  },
  ...expoConfig,
  {
    plugins: { local: localRules },
    rules: {
      'local/no-physical-layout': 'error',
      'local/no-hex-color-literal': 'error',
      'local/no-raw-text': 'error',
    },
  },
];
