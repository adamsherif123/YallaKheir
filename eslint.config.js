'use strict';

const expoConfig = require('eslint-config-expo/flat');
const localRules = require('./eslint-rules');

module.exports = [
  {
    ignores: ['node_modules/**', '.expo/**', 'dist/**', 'build/**', 'eslint-rules/**'],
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
