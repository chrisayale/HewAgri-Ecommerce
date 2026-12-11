/** @type {import('ts-jest').JestConfigWithTsJest} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  rootDir: '.',
  testMatch: ['<rootDir>/src/**/*.test.ts'],
  // These tests only exercise pure middleware functions (auth, cooperative
  // isolation) with mocked req/res/next and mocked Sequelize calls - they
  // never hit a real MySQL connection, so no DB is required to run them.
  setupFiles: ['<rootDir>/jest.setup.js'],
  clearMocks: true,
};
