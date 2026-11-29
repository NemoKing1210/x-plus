import test from 'node:test';
import assert from 'node:assert/strict';
import { trimToasts } from '../src/ui/toast-queue.js';

/**
 * The toast host keeps at most `max` live toasts. Overflow used to be trimmed
 * with `while (host.children.length >= max) dismissElement(host.firstElementChild)`,
 * but `dismissElement` removes the node asynchronously, so the loop condition
 * never changed and the tab froze on the fifth toast.
 */

function fakeHost(count, { leaving = 0 } = {}) {
  const children = [];
  for (let i = 0; i < count; i += 1) {
    const node = {
      id: i,
      dataset: i < leaving ? { xpLeaving: '1' } : {},
      remove() {
        const index = children.indexOf(node);
        if (index !== -1) children.splice(index, 1);
      },
    };
    children.push(node);
  }
  return {
    get children() {
      return children;
    },
  };
}

test('trimming terminates and leaves room for the incoming toast', () => {
  const host = fakeHost(5);
  trimToasts(host, 4);
  // Four were already shown, so one goes away and the new toast fits.
  assert.equal(host.children.length, 3);
  assert.deepEqual(host.children.map((node) => node.id), [2, 3, 4]);
});

test('trimming never removes more than needed', () => {
  const host = fakeHost(3);
  trimToasts(host, 4);
  assert.equal(host.children.length, 3);
});

test('a toast that is already leaving is not counted as a live slot', () => {
  const host = fakeHost(6, { leaving: 2 });
  trimToasts(host, 4);
  // The two leaving toasts stay; the oldest of the four live ones goes.
  assert.deepEqual(host.children.map((node) => node.id), [0, 1, 3, 4, 5]);
});
