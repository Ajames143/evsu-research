module.exports = {
  testEnvironment: 'node',
  coverageDirectory: 'coverage',

  // uuid v14 ships ESM only and node_modules is not transformed, so requiring
  // any route that reaches middleware/upload.js (proposals, chat, settings)
  // failed to load at all. See tests/mocks/uuid.js.
  moduleNameMapper: {
    '^uuid$': '<rootDir>/tests/mocks/uuid.js',
  },

  collectCoverageFrom: [
    'routes/**/*.js',
    'services/**/*.js',
    'middleware/**/*.js',
    'utils/**/*.js',
    '!**/node_modules/**',
    '!tests/**',
  ],
};
