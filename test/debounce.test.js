import test from 'node:test';
import assert from 'node:assert/strict';
import { debounce } from '../src/utils/dom.js';

/**
 * The shared DOM scan uses a trailing debounce. X mutates the timeline
 * continuously while scrolling, so a debounce without a maximum wait can be
 * postponed forever and new posts never get their buttons. `maxWait` bounds
 * that delay without changing the quiet-period behaviour.
 */

test('a plain debounce waits for a quiet period', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 0 });
  let calls = 0;
  const run = debounce(() => {
    calls += 1;
  }, 50);
  run();
  t.mock.timers.tick(49);
  assert.equal(calls, 0);
  t.mock.timers.tick(1);
  assert.equal(calls, 1);
  run.cancel();
});

test('a burst still coalesces into one call', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 0 });
  let calls = 0;
  const run = debounce(() => {
    calls += 1;
  }, 50, 1000);
  for (let i = 0; i < 4; i += 1) {
    run();
    t.mock.timers.tick(10);
  }
  t.mock.timers.tick(50);
  assert.equal(calls, 1);
  run.cancel();
});

test('maxWait fires even while calls keep coming', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 0 });
  let calls = 0;
  const run = debounce(() => {
    calls += 1;
  }, 50, 100);

  // A stream that never leaves a 50 ms quiet gap.
  for (let i = 0; i < 10; i += 1) {
    run();
    t.mock.timers.tick(30);
  }

  // The 100 ms cap fired during the stream rather than waiting for the end.
  assert.ok(calls >= 1, `expected at least one call, got ${calls}`);
  run.cancel();
});

test('maxWait calls carry the latest arguments', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 0 });
  const seen = [];
  const run = debounce((value) => {
    seen.push(value);
  }, 50, 100);
  run('first');
  t.mock.timers.tick(30);
  run('second');
  t.mock.timers.tick(30);
  run('third');
  t.mock.timers.tick(40);
  assert.deepEqual(seen, ['third']);
  run.cancel();
});
