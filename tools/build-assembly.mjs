// Builds src/data/assembly.json from the pinned docs export (.reference-cache/docs-llms-full.txt):
// every module's documented assembly steps in order, with each step's "Parts needed" table (part
// numbers, actuator IDs, fasteners, cables and counts), its "Tools and supplies" list and its URL,
// plus the parts of the three units the docs have you prepare first (battery, RPU, head).
// Only structured facts and short step titles are extracted; instruction prose is not copied.
// Usage: node tools/build-assembly.mjs
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const FULL = readFileSync('.reference-cache/docs-llms-full.txt', 'utf8');
const sha = (s) => createHash('sha256').update(s).digest('hex');
const pins = JSON.parse(readFileSync('references/pins.json', 'utf8'));
const docsPin = pins.sources.find((s) => s.id === 'docs.asimov.inc');
if (sha(FULL) !== docsPin.files['docs-llms-full.txt'].sha256) throw new Error('docs-llms-full.txt does not match the pin');

const MODULES = [
  { id: 'left-leg', slug: 'left-leg-module', label: 'Left leg', prefix: '600' },
  { id: 'right-leg', slug: 'right-leg-module', label: 'Right leg', prefix: '500' },
  { id: 'pelvis', slug: 'pelvis-module', label: 'Pelvis', prefix: '200' },
  { id: 'left-arm', slug: 'left-arm-module', label: 'Left arm', prefix: '400' },
  { id: 'right-arm', slug: 'right-arm-module', label: 'Right arm', prefix: '300' },
  { id: 'torso', slug: 'torso-module', label: 'Torso and head', prefix: '100' },
];
// Units prepared before the module steps. A step that lists one ("Battery assembly from Battery
// Setup") brings all of its parts.
const PREP = 'https://docs.asimov.inc/asimov/1/build/assembly-preparations';
const SETUPS = [
  { id: 'battery-setup', url: `${PREP}/battery-setup`, row: /^Battery assembly/ },
  { id: 'rpu-setup', url: `${PREP}/compute-module-setup/rpu-setup`, row: /^Robot Processing Unit/ },
  { id: 'head-compute-unit-setup', url: `${PREP}/compute-module-setup/head-compute-unit-setup`, row: /^Head assembly from/ },
];
// Items a table lists by name and the docs number elsewhere in their text ("Pi 5 (part `700_09X`)").
const NUMBERED = { 'Raspberry Pi 5': '700_09X', 'Radxa CM5': '100_15X' };

// ---- pages: every one states its own URL and its place in the manual ----
const pages = new Map();
for (const text of FULL.split(/\n(?=# [^\n]+\n)/)) {
  const url = text.match(/^- Page: (\S+)$/m)?.[1];
  if (!url) continue;
  const section = text.match(/^- Section: (.+)$/m)?.[1].split(' › ') ?? [];
  pages.set(url, { title: text.trim().split('\n', 1)[0].replace(/^# /, '').trim(), group: section.at(-1), text });
}

/** Cell text without links, code marks and the manual's 3D-view colour hints. */
const plain = (s) => s.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/`/g, '').replace(/\s*\(highlighted in [^)]*\)/g, '').replace(/\s+/g, ' ').trim();

function parsePage(page) {
  const out = { parts: [], fasteners: [], cables: [], tools: [], carried: [] };
  const start = page.text.indexOf('\n## Parts needed');
  if (start < 0) return out;
  const block = page.text.slice(start, page.text.indexOf('\n## Instructions', start));
  const [table, tools = ''] = block.split('**Tools and supplies**');
  const labels = new Map();
  for (const line of table.split('\n').filter((l) => l.startsWith('|'))) {
    const cells = line.split('|').slice(1, -1).map((c) => c.trim());
    if (cells.length !== 3) throw new Error(`${page.title}: unexpected row ${line}`);
    const [label, cell, countText] = cells;
    if (cell === 'Part' || /^:?-+:?$/.test(cell)) continue;
    const text = plain(cell);
    const count = /^\d+$/.test(countText) ? Number(countText) : null;
    const countNote = count === null ? countText : null;
    if (label) labels.set(label, text);
    const setup = SETUPS.find((s) => s.row.test(text));
    const cable = text.match(/^(.*?\bcable)(?:, (.*))?$/);
    const numbers = [...cell.matchAll(/`(\d{3}_\d{2}[A-Z])`/g)].map((m) => m[1]);
    if (setup) out.carried.push({ text, count, setup: setup.id });
    // Work from an earlier step or module, also when the row names a part or bolt inside it.
    else if (/from Step \d+|^Completed |assembly containing|carried with/i.test(text)) out.carried.push({ text, count });
    else if (/^M[\d.]+x\d+ (Socket|Flat) bolt$/.test(text)) out.fasteners.push({ name: text, count, countNote });
    else if (cable && (!numbers.length || cable[2])) out.cables.push({ name: cable[1], count, countNote: cable[2] ?? countNote });
    else {
      if (numbers.length > 1) throw new Error(`${page.title}: several part numbers in ${line}`);
      const id = text.match(/\(ID (\d+)\)/);
      const raw = numbers[0] ?? NUMBERED[text] ?? null;
      const name = text.replace(/\s*\(ID \d+\)/, '').replace(/\s*\(part \d{3}_\d{2}[A-Z]\)/, '').replace(/^\d{3}_\d{2}[A-Z]\s*/, '').trim();
      out.parts.push({ raw: raw ?? text, partNumber: raw ? `ASV1_${raw}` : null, label: raw ? name || null : null, count, countNote, actuatorId: id ? Number(id[1]) : null });
    }
  }
  // "3 mm hex key (B, D)": the letters point at rows of the table.
  for (const line of tools.split('\n').filter((l) => l.startsWith('- '))) {
    const m = line.slice(2).trim().match(/^(.*?)(?:\s*\(([A-Z](?:, [A-Z])*)\))?$/);
    out.tools.push({ name: plain(m[1]), for: (m[2]?.split(', ') ?? []).map((l) => labels.get(l) ?? (() => { throw new Error(`${page.title}: no row ${l}`); })()) });
  }
  return out;
}

const modules = MODULES.map((mod) => {
  const base = `https://docs.asimov.inc/asimov/1/build/assembly-steps/${mod.slug}/`;
  const steps = [...pages].flatMap(([url, page]) => {
    const n = url.startsWith(base) ? Number(url.match(/\/step-(\d+)$/)?.[1]) : NaN;
    return n ? [{ n, url, page }] : [];
  }).sort((a, b) => a.n - b.n).map(({ n, url, page }) => ({
    id: `${mod.id}/${String(n).padStart(2, '0')}`,
    n,
    title: page.title.replace(/^Step \d+: /, ''),
    group: page.group.replace(/\s*[+&]\s*/g, ' and '),
    url,
    ...parsePage(page),
    requires: n > 1 ? [`${mod.id}/${String(n - 1).padStart(2, '0')}`] : [],
  }));
  steps.forEach((s, k) => { if (s.n !== k + 1) throw new Error(`${mod.id}: step ${k + 1} is missing`); });
  return { id: mod.id, label: mod.label, prefix: mod.prefix, steps };
});
const setups = SETUPS.map((s) => {
  const page = pages.get(s.url);
  return { id: s.id, title: page.title, url: s.url, ...parsePage(page) };
});

// Cross-module prerequisites stated by the integration steps.
const req = (mod, n, dep) => { const s = modules.find((m) => m.id === mod).steps.find((x) => x.n === n); s.requires.push(dep); };
const last = (id) => { const m = modules.find((x) => x.id === id); return m.steps.at(-1).id; };
req('pelvis', 7, last('right-leg'));
req('pelvis', 8, last('left-leg'));
req('torso', 5, last('left-arm'));
req('torso', 5, last('right-arm'));
req('torso', 6, last('pelvis'));

const finish = pages.get('https://docs.asimov.inc/asimov/1/build/assembly-steps/finish-assembly');
const doc = {
  source: { origin: 'https://docs.asimov.inc (llms-full.txt)', sha256: docsPin.files['docs-llms-full.txt'].sha256, retrievedAt: docsPin.retrievedAt, note: 'Step titles, part numbers, counts, tool names and URLs are extracted; instruction text is linked, not copied.' },
  modules,
  setups,
  finish: { title: finish.title, url: 'https://docs.asimov.inc/asimov/1/build/assembly-steps/finish-assembly', requires: [last('torso')] },
};
writeFileSync('src/data/assembly.json', JSON.stringify(doc, null, 1));
for (const m of modules) console.log(`${m.label.padEnd(15)} ${m.steps.length} steps, ${m.steps.reduce((n, s) => n + s.parts.length, 0)} part rows, ${m.steps.reduce((n, s) => n + s.fasteners.reduce((k, f) => k + (f.count ?? 0), 0), 0)} fasteners listed`);
const show = (s) => `parts: ${s.parts.map((p) => (p.partNumber ?? p.raw) + (p.label ? ` [${p.label}]` : '') + (p.count ? '×' + p.count : '')).join(', ')} | fasteners: ${s.fasteners.map((f) => f.name + '×' + (f.count ?? f.countNote)).join(', ')} | cables: ${s.cables.map((c) => c.name + '×' + c.count + (c.countNote ? ` (${c.countNote})` : '')).join(', ')} | tools: ${s.tools.map((t) => t.name + (t.for.length ? ` for ${t.for.join(' + ')}` : '')).join(', ')} | carried: ${s.carried.map((c) => c.text).join(', ')}`;
if (process.argv.includes('--list')) for (const s of [...modules.flatMap((m) => m.steps), ...setups]) console.log(`${s.id} ${s.title} | ${show(s)}`);
