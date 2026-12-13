import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';

import { Latest, resultFor, type Result } from '../src/core/latest';

const DELAY = 200;
const settle = () => new Promise((resolve) => setImmediate(resolve));

/** Work that finishes only when told to, even if aborted. */
function setUp(t: TestContext) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const runs: {
    inputs: string;
    signal: AbortSignal;
    resolve: (output: string) => void;
    reject: (reason: unknown) => void;
  }[] = [];
  const results: Result<string, string>[] = [];
  const latest = new Latest<string, string>(
    (inputs, signal) =>
      new Promise((resolve, reject) => runs.push({ inputs, signal, resolve, reject })),
    (result) => results.push(result),
    DELAY,
  );
  return { latest, runs, results };
}

test('a burst of changes runs once, for the last of them', (t) => {
  const { latest, runs } = setUp(t);
  latest.start('a');
  t.mock.timers.tick(DELAY - 1);
  latest.start('b');
  t.mock.timers.tick(DELAY - 1);
  assert.equal(runs.length, 0);
  t.mock.timers.tick(1);
  assert.deepEqual(
    runs.map((run) => run.inputs),
    ['b'],
  );
});

test('a replaced run is aborted and its late result dropped', async (t) => {
  const { latest, runs, results } = setUp(t);
  latest.start('old');
  t.mock.timers.tick(DELAY);
  latest.start('new');
  t.mock.timers.tick(DELAY);
  assert.equal(runs[0].signal.aborted, true);
  runs[1].resolve('new picture');
  await settle();
  runs[0].resolve('old picture');
  await settle();
  assert.deepEqual(results, [{ inputs: 'new', output: 'new picture', error: null }]);
});

test('cancelling drops waiting and running work', async (t) => {
  const { latest, runs, results } = setUp(t);
  latest.start('waiting');
  latest.cancel();
  t.mock.timers.tick(DELAY);
  assert.equal(runs.length, 0);
  latest.start('running');
  t.mock.timers.tick(DELAY);
  latest.cancel();
  runs[0].reject(new Error('Cancelled'));
  await settle();
  assert.deepEqual(results, []);
});

test('failures are reported as messages', async (t) => {
  const { latest, runs, results } = setUp(t);
  latest.start('a');
  t.mock.timers.tick(DELAY);
  runs[0].reject(new Error('Out of memory'));
  await settle();
  assert.deepEqual(results, [{ inputs: 'a', output: null, error: 'Out of memory' }]);
});

test('a result for other inputs stays visible but counts as busy', () => {
  const result = { inputs: 'old', output: 'old picture', error: null };
  assert.deepEqual(resultFor(result, 'new'), { output: 'old picture', busy: true, error: null });
  assert.deepEqual(resultFor(result, 'old'), { output: 'old picture', busy: false, error: null });
  assert.deepEqual(resultFor(null, 'new'), { output: null, busy: true, error: null });
});

test('an old error disappears once the inputs change', () => {
  const result = { inputs: 'old', output: null, error: 'Out of memory' };
  assert.equal(resultFor(result, 'old').error, 'Out of memory');
  assert.equal(resultFor(result, 'new').error, null);
});
