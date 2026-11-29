/**
 * Read a picked backup file, turning a read failure into `null`. `File.text()`
 * is async and can reject (file moved, permission, a manager that blocks the
 * Blob API); the change handler must show the import error instead of leaving
 * an unhandled rejection.
 *
 * @param {File | null | undefined} file
 * @returns {Promise<string | null>}
 */
export async function readBackupFile(file) {
  if (!file?.text) return null;
  try {
    return await file.text();
  } catch {
    return null;
  }
}
