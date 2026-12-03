import { readFileSync } from 'node:fs';
import { SUPPORTED_LOCALES } from '../../../src/i18n/meta.js';
import { BASE_PATH } from '../../lib/config.js';
import { parseDocs } from '../../lib/docs.js';

export default Object.fromEntries(
  SUPPORTED_LOCALES.map((locale) => {
    const name = locale === 'en' ? 'README.md' : `README.${locale}.md`;
    const markdown = readFileSync(new URL(`../../../${name}`, import.meta.url), 'utf8');
    return [locale, parseDocs(markdown, { locale, basePath: BASE_PATH })];
  }),
);
