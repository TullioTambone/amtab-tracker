import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getWithRetry } from './api.js';

const noWait = () => Promise.resolve();
const reply = (status) => ({ ok: status === 200, status, json: async () => ['ok'] });

test('riprova finché il server non è pronto (503)', async () => {
  const seq = [503, 503, 200];
  globalThis.fetch = async () => reply(seq.shift());
  assert.deepEqual(await getWithRetry('/stops', { wait: noWait }), ['ok']);
});

test('non riprova su un errore definitivo (404)', async () => {
  let calls = 0;
  globalThis.fetch = async () => { calls++; return reply(404); };
  await assert.rejects(getWithRetry('/stops', { wait: noWait }));
  assert.equal(calls, 1);
});
