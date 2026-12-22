// Sources drawer: what this workshop is built from, at which exact revision, under which licence,
// and which values are hardware facts versus simulation or illustration.
import { h } from './dom.ts';
import { icon, stamp } from './components.ts';
import { BOM } from '../catalog/catalog.ts';
import { SUPPORT, supportReady } from '../config/support.ts';
import { LINKS } from '../config/links.ts';

const a = (href: string, text: string) => h('a', { class: 'ext', href, target: '_blank', rel: 'noopener' }, text, icon('link'));

function source(title: string, lines: (string | Node)[], links: [string, string][], badge?: Parameters<typeof stamp>[0]): HTMLElement {
  return h('div', { class: 'src' }, h('p', { class: 'src__title' }, title, badge ? [' ', stamp(badge)] : null), ...lines.map((l) => h('p', { style: 'margin:2px 0' }, l)), h('p', { class: 'row', style: 'margin:6px 0 0' }, ...links.map(([u, t]) => a(u, t))));
}

export function sourcesContent(): HTMLElement {
  return h('div', null,
    h('p', { class: 'lede' }, 'ASIMOV WORKSHOP is an independent educational project. It is not affiliated with or endorsed by Menlo Research. Everything shown below is pinned to an exact revision.'),
    h('h3', null, 'Robot'),
    source('Asimov 1 CAD (full-body assembly, 1,184 part instances)', ['menloresearch/asimov-1 @ f71f3fe (2026-10-06), mechanical/ASV1/FullBodyAssembly/Asimov_1.STEP, 520 MB. Tessellated, registered to the simulation model and simplified by this project.', 'Licence: CERN-OHL-S-2.0. Derived meshes keep that licence.'], [['https://github.com/menloresearch/asimov-1/tree/f71f3fe87ddfa6b7aac2a5cddeaad5dbbc19cca7/mechanical/ASV1', 'CAD at f71f3fe']], 'SOURCE SPEC'),
    source('Simulation model (MJCF)', ['menloresearch/asimov-1 @ 35ae7b3 (the policy viewer’s pinned submodule), sim-model/xmls/asimov_1.xml. 23 hinge joints, neck fixed, 32.22 kg. Visual meshes removed for physics; dynamics verified identical.'], [['https://github.com/menloresearch/asimov-1/tree/35ae7b3581ce36762bfddb00b8fc5e7c957ee7fa/sim-model', 'sim-model at 35ae7b3']], 'SIM VALUE'),
    source('Newer simulation models (25-DOF and 27-DOF)', ['menloresearch/asimov-1 @ 43aa368, sim-model/asimov_1_25dof and asimov_1_27dof: the neck joints in the joint explorer and the gripper on the gripper bench. Display only: TEST runs the 23-DOF model above, the one the walking policy was trained on.'], [['https://github.com/menloresearch/asimov-1/tree/43aa368adebcce099c3d80d33b37df68b6d48bf1/sim-model', 'sim-model at 43aa368']], 'SIM VALUE'),
    source('Bill of materials', [`${BOM.source.document}, ${BOM.source.revision}. Per-part facts are shown with their sheet and row; the workbook itself is not redistributed.`, BOM.source.licence], [], 'SOURCE SPEC'),
    source('Cable lists', ['asimovinc/asimov-1 @ 844a6e6 (2026-12-14), electrical/wiring and the power board’s layout: which ends each cable has, how long it is and which connectors it carries. The way it takes through the robot is drawn by this project and not documented.', 'Licence: CERN-OHL-S-2.0.'], [['https://github.com/asimovinc/asimov-1/tree/844a6e625fb89bb0abe45617a141c32793efdbc1/electrical/wiring', 'Cable lists at 844a6e6']], 'SOURCE SPEC'),
    source('Documentation', ['docs.asimov.inc (docs.menlo.ai until late 2026): assembly steps, module checklists, preparation pages and system tour, retrieved 2026-12-22 (full-text export, SHA-256 pinned). Step titles, counts and tool names are cited and linked.'], [['https://docs.asimov.inc/asimov/1/overview', 'Asimov 1 docs'], ['https://docs.asimov.inc/asimov/1/build/assembly-steps', 'Assembly steps']], 'SOURCE SPEC'),
    h('h3', null, 'Policy and physics'),
    source('Walking policy model_aug_18_1', ['menloresearch/humanoid-policy-viewer @ 0c21078. ONNX MLP 78 → 512 → 256 → 128 → 23, trained in Isaac Lab (PhysX). Gains, torque limits, default pose and action scale from its env.yaml.', 'Licence: BSD-3-Clause (viewer notices). Run here in MuJoCo: a sim-to-sim transfer, not a hardware result.'], [['https://github.com/menloresearch/humanoid-policy-viewer/tree/0c2107805ec2a82c2788b7e2fdd06c7aaa8e18a8', 'Viewer at 0c21078']], 'SIM VALUE'),
    source('Physics engine', ['MuJoCo 3.3.8 compiled to WebAssembly (mujoco-js 0.0.7, the version the upstream viewer locks). Apache-2.0.'], [['https://github.com/google-deepmind/mujoco', 'MuJoCo']]),
    h('h3', null, 'How to read the labels'),
    h('p', null, stamp('SOURCE SPEC'), ' stated in Menlo documentation, the BOM or the CAD.'),
    h('p', null, stamp('SIM VALUE'), ' a value of the simulation model or policy configuration.'),
    h('p', null, stamp('CAD DERIVED'), ' measured from the published CAD by this project.'),
    h('p', null, stamp('APPROXIMATION'), ' a simplified model, valid only in the range stated.'),
    h('p', null, stamp('ILLUSTRATIVE'), ' shown to explain; not specified by any source.'),
    h('h3', null, 'This project'),
    source('ASIMOV WORKSHOP', ['Original code and original workshop assets by @21nemus. The code is MIT; files derived from Menlo’s releases keep their licences. The lab is inspired by Menlo’s lab, not a replica of it.', 'The repository’s docs/SOURCES.md, docs/LICENSES.md and docs/DISCREPANCIES.md hold the full register.'],
      [[LINKS.repository, 'Source code on GitHub'], [LINKS.makerX, '@21nemus on X'], [LINKS.asimovX, '@asimovinc on X (Asimov 1)']]),
    source('Song: Jingle Bolts', ['Words, middle part, arrangement and all sounds by this project, computed without samples. The tune of the chorus is “Jingle Bells” by James Lord Pierpont (1857, public domain).'], []),
    supportReady() ? supportCard() : null,
  );
}

/** Rendered only when the maintainer has enabled support and added verified entries. */
function supportCard(): HTMLElement {
  return h('div', { class: 'src' },
    h('p', { class: 'src__title' }, 'Support this project'),
    SUPPORT.message ? h('p', { style: 'margin:2px 0' }, SUPPORT.message) : null,
    ...SUPPORT.links.filter((l) => /^https:\/\//.test(l.url)).map((l) => h('p', { style: 'margin:2px 0' }, a(l.url, l.label))),
    ...SUPPORT.addresses.filter((x) => x.address.trim()).map((x) => h('p', { style: 'margin:4px 0' }, `${x.network}: `, h('code', { class: 'mono', style: 'user-select:all;overflow-wrap:anywhere' }, x.address), x.note ? h('small', { style: 'display:block;color:var(--ink-3)' }, x.note) : null)),
    h('p', { class: 'fine' }, 'Plain links and addresses only: nothing here connects a wallet or sends anything.'),
  );
}
