// The pinned docs export (.reference-cache/docs-llms-full.txt) split into its pages. Refuses to
// run on a text that does not match the hash in references/pins.json.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const FULL = readFileSync('.reference-cache/docs-llms-full.txt', 'utf8');
export const docsPin = JSON.parse(readFileSync('references/pins.json', 'utf8')).sources.find((s) => s.id === 'docs.asimov.inc');
export const docsHash = docsPin.files['docs-llms-full.txt'].sha256;
if (createHash('sha256').update(FULL).digest('hex') !== docsHash) throw new Error('docs-llms-full.txt does not match the pin');

/** URL -> page: every page of the export states its own URL and its place in the manual. */
export const pages = new Map();
for (const text of FULL.split(/\n(?=# [^\n]+\n)/)) {
  const url = text.match(/^- Page: (\S+)$/m)?.[1];
  if (!url) continue;
  const section = text.match(/^- Section: (.+)$/m)?.[1].split(' › ') ?? [];
  pages.set(url, { title: text.trim().split('\n', 1)[0].replace(/^# /, '').trim(), group: section.at(-1), text });
}

/** Cell text without links, code marks and the manual's 3D-view colour hints. */
export const plain = (s) => s.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/`/g, '').replace(/\s*\(highlighted in [^)]*\)/g, '').replace(/\s+/g, ' ').trim();

/** Rows of a table (its header and rule left out), as trimmed cells. */
export const tableRows = (text) => text.split('\n').filter((l) => l.startsWith('|')).map((l) => l.split('|').slice(1, -1).map((c) => c.trim())).slice(2);
