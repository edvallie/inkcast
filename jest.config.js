// Screen tests only. Everything under tests/*.test.ts runs on Node's own test runner.
module.exports = {
  preset: 'jest-expo/android',
  testMatch: ['<rootDir>/tests/ui/**/*.test.tsx'],
  setupFilesAfterEnv: ['<rootDir>/tests/ui/setup.ts'],
  fakeTimers: { enableGlobally: true },
  // The first run compiles React Native during the first tests, which can take far longer than 5 s.
  testTimeout: 60_000,
};
