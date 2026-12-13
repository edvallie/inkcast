// Screen tests only. Everything under tests/*.test.ts runs on Node's own test runner.
module.exports = {
  preset: 'jest-expo/android',
  testMatch: ['<rootDir>/tests/ui/**/*.test.tsx'],
  setupFilesAfterEnv: ['<rootDir>/tests/ui/setup.ts'],
  fakeTimers: { enableGlobally: true },
};
