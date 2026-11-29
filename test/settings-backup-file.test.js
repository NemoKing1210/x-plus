import test from 'node:test';
import assert from 'node:assert/strict';
import { readBackupFile } from '../src/features/settings/tabs/backup-file.js';

/**
 * Reading a picked file can fail (file moved, permission, a manager blocking
 * `Blob.text`) and the `change` handler is async, so the rejection used to be
 * unhandled: nothing happened and no message was shown.
 */

test('a readable file resolves to its text', async () => {
  const file = { text: async () => '{"general":{}}' };
  assert.equal(await readBackupFile(file), '{"general":{}}');
});

test('a failed read resolves to null instead of rejecting', async () => {
  const file = {
    text: async () => {
      throw new Error('NotReadableError');
    },
  };
  assert.equal(await readBackupFile(file), null);
});

test('no picked file is not an error', async () => {
  assert.equal(await readBackupFile(null), null);
});
