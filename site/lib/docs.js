import MarkdownIt from 'markdown-it';
import { BLOB_BASE, RAW_BASE } from './config.js';
import { README_SECTIONS } from './sections.js';

const START = '<!-- xp:readme -->';
const END = '<!-- /xp:readme -->';

export function stripGeneratedHeader(markdown) {
  const start = markdown.indexOf(START);
  const end = markdown.indexOf(END);
  if (start < 0 || end < start) {
    throw new Error('README is missing the <!-- xp:readme --> block');
  }
  return markdown.slice(0, start) + markdown.slice(end + END.length);
}

export function rewriteHref(href, { blobBase = BLOB_BASE } = {}) {
  if (!href || /^(?:#|mailto:|https?:)/i.test(href)) return href;
  return `${blobBase}/${href.replace(/^\.\//, '')}`;
}

export function rewriteImage(src, { rawBase = RAW_BASE, assetBase = '/x-plus/assets/' } = {}) {
  const prefix = `${rawBase}/docs/screenshots/`;
  if (src && src.startsWith(prefix)) {
    return `${assetBase}screenshots/${src.slice(prefix.length)}`;
  }
  return src;
}

/**
 * Turn one localized README into documentation HTML plus a table of contents.
 * Heading ids are canonical English ids from README_SECTIONS, identical in
 * every locale; the localized heading text is used for the TOC labels.
 */
export function parseDocs(markdown, options = {}) {
  const {
    locale = 'en',
    basePath = '/x-plus/',
    rawBase = RAW_BASE,
    blobBase = BLOB_BASE,
  } = options;

  const md = new MarkdownIt({ html: true, linkify: false, typographer: false });

  md.renderer.rules.link_open = (tokens, idx, opts, env, self) => {
    const token = tokens[idx];
    const href = token.attrGet('href');
    if (href) token.attrSet('href', rewriteHref(href, { blobBase }));
    return self.renderToken(tokens, idx, opts);
  };

  md.renderer.rules.image = (tokens, idx, opts, env, self) => {
    const token = tokens[idx];
    const src = token.attrGet('src');
    if (src) token.attrSet('src', rewriteImage(src, { rawBase, assetBase: `${basePath}assets/` }));
    token.attrSet('alt', self.renderInlineAsText(token.children ?? [], opts, env));
    return self.renderToken(tokens, idx, opts);
  };

  const tokens = md.parse(stripGeneratedHeader(markdown), {});

  // Drop the leading repository title (<h1>X Plus</h1>); each page renders its own.
  if (tokens[0] && tokens[0].type === 'heading_open' && tokens[0].tag === 'h1') {
    tokens.splice(0, 3);
  }

  const toc = [];
  let current = null;
  let next = 0;

  for (let index = 0; index < tokens.length; index++) {
    const token = tokens[index];
    if (token.type !== 'heading_open') continue;

    const entry = README_SECTIONS[next];
    const text = tokens[index + 1]?.content ?? '';
    const level = Number(token.tag.slice(1));
    if (!entry || entry.level !== level) {
      throw new Error(
        `README heading structure changed (${locale}) — expected ` +
        `"${entry ? entry.en : 'no more headings'}" (h${entry ? entry.level : '?'}), ` +
        `found "${text}" (h${level})`,
      );
    }
    if (locale === 'en' && text !== entry.en) {
      throw new Error(
        `README heading structure changed (${locale}) — expected "${entry.en}" (h${level}), ` +
        `found "${text}" (h${level})`,
      );
    }

    token.attrSet('id', entry.id);
    token.attrJoin('class', 'docs-heading');

    if (entry.level === 2) {
      current = { id: entry.id, text, level: 2, children: [] };
      toc.push(current);
    } else {
      if (!current) throw new Error(`README heading "${text}" (h${level}) has no parent section`);
      current.children.push({ id: entry.id, text, level: 3 });
    }
    next += 1;
  }

  if (next < README_SECTIONS.length) {
    const missing = README_SECTIONS.slice(next).map((section) => `"${section.en}" (h${section.level})`);
    throw new Error(`README heading structure changed (${locale}) — missing ${missing.join(', ')}`);
  }

  return { html: md.renderer.render(tokens, md.options, {}), toc };
}
