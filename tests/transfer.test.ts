import assert from 'node:assert/strict';
import { test } from 'node:test';

import { AbortError } from '../src/core/async';
import { Transfer, type TransferStatus } from '../src/core/transfer';
import type { SendOptions } from '../src/core/types';

const settle = () => new Promise((resolve) => setImmediate(resolve));

/** A job that ends only when told to, however it was cancelled. */
function pendingJob() {
  const state = { options: null as SendOptions | null, finish: (_error?: Error) => {} };
  const job = (options: SendOptions) =>
    new Promise<void>((resolve, reject) => {
      state.options = options;
      state.finish = (error) => (error ? reject(error) : resolve());
    });
  return { state, job };
}

function setUp() {
  const statuses: TransferStatus[] = [];
  const transfer = new Transfer((status) => statuses.push(status));
  return { statuses, transfer, last: () => statuses.at(-1) };
}

test('reports progress in whole percents, then success', async () => {
  const { statuses, transfer } = setUp();
  transfer.start(async ({ onProgress }) => {
    onProgress?.({ stage: 'sending', fraction: 0.101 });
    onProgress?.({ stage: 'sending', fraction: 0.109 });
    onProgress?.({ stage: 'sending', fraction: 0.112 });
    onProgress?.({ stage: 'finishing' });
  });
  await settle();
  assert.deepEqual(statuses, [
    { kind: 'sending', progress: { stage: 'preparing' } },
    { kind: 'sending', progress: { stage: 'sending', fraction: 0.1 } },
    { kind: 'sending', progress: { stage: 'sending', fraction: 0.11 } },
    { kind: 'sending', progress: { stage: 'finishing' } },
    { kind: 'done' },
  ]);
});

test('reports a failure and can then try again', async () => {
  const { transfer, last } = setUp();
  transfer.start(() => Promise.reject(new Error('The display disconnected')));
  await settle();
  assert.deepEqual(last(), { kind: 'error', message: 'The display disconnected' });
  transfer.start(async () => {});
  await settle();
  assert.deepEqual(last(), { kind: 'done' });
});

test('ignores a second start while one is running', async () => {
  const { transfer, last } = setUp();
  const first = pendingJob();
  const second = pendingJob();
  transfer.start(first.job);
  await settle();
  transfer.start(second.job);
  first.state.finish();
  await settle();
  assert.equal(second.state.options, null);
  assert.deepEqual(last(), { kind: 'done' });
});

test('cancelling goes idle at once and stays quiet afterwards', async () => {
  const { statuses, transfer, last } = setUp();
  const { state, job } = pendingJob();
  transfer.start(job);
  await settle();
  transfer.cancel();
  assert.equal(state.options?.signal?.aborted, true);
  assert.deepEqual(last(), { kind: 'idle' });
  const count = statuses.length;
  state.options?.onProgress?.({ stage: 'connecting' });
  state.finish(new AbortError());
  await settle();
  transfer.cancel();
  assert.equal(statuses.length, count);
});

test('a job started after cancelling waits for the cancelled one to let go', async () => {
  const { transfer, last } = setUp();
  const first = pendingJob();
  const second = pendingJob();
  transfer.start(first.job);
  await settle();
  transfer.cancel();
  transfer.start(second.job);
  await settle();
  assert.equal(second.state.options, null);
  assert.deepEqual(last(), { kind: 'sending', progress: { stage: 'preparing' } });

  first.state.finish(new AbortError());
  await settle();
  assert.notEqual(second.state.options, null);
  second.state.finish();
  await settle();
  assert.deepEqual(last(), { kind: 'done' });
});

test('a job cancelled while waiting never runs', async () => {
  const { transfer, last } = setUp();
  const first = pendingJob();
  const second = pendingJob();
  transfer.start(first.job);
  await settle();
  transfer.cancel();
  transfer.start(second.job);
  transfer.cancel();
  first.state.finish(new AbortError());
  await settle();
  assert.equal(second.state.options, null);
  assert.deepEqual(last(), { kind: 'idle' });
});
