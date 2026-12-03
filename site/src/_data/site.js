import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import {
  LOCALE_ALIASES,
  LOCALE_NATIVE_NAMES,
  SUPPORTED_LOCALES,
} from '../../../src/i18n/meta.js';
import {
  BASE_PATH,
  BLOB_BASE,
  RAW_INSTALL_URL,
  REPO_URL,
  SITE_ORIGIN,
} from '../../lib/config.js';

const pkg = JSON.parse(readFileSync(new URL('../../../package.json', import.meta.url), 'utf8'));

const hash = createHash('sha1');
for (const file of ['styles.css', 'site.js']) {
  hash.update(readFileSync(new URL(`../assets/${file}`, import.meta.url)));
}

export default {
  locales: SUPPORTED_LOCALES,
  names: LOCALE_NATIVE_NAMES,
  aliases: LOCALE_ALIASES,
  version: pkg.version,
  assetVersion: hash.digest('hex').slice(0, 8),
  basePath: BASE_PATH,
  origin: SITE_ORIGIN,
  ogImage: `${SITE_ORIGIN}${BASE_PATH}assets/screenshots/settings-panel.png`,
  rawInstallUrl: RAW_INSTALL_URL,
  repoUrl: REPO_URL,
  changelogUrl: `${BLOB_BASE}/CHANGELOG.md`,
  issuesUrl: `${REPO_URL}/issues`,
  licenseUrl: `${BLOB_BASE}/LICENSE`,
};
