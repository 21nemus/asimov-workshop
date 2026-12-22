# Sources

Everything ASIMOV WORKSHOP shows comes from one of the sources below, pinned to an exact
revision. `references/pins.json` records the SHA-256 of every file read (136 files across the
repositories plus the docs export). `npm run sources:verify` re-hashes a local copy against it
and `npm run sources:fetch` restores the pinned files into `.reference-cache/`.

Repositories retrieved 2026-10-09. Docs export re-pinned 2026-10-21 after Menlo relaunched the
User Manual (what changed: `docs/DISCREPANCIES.md`, D1–D3) and again 2026-12-22 from its new address,
docs.asimov.inc (D4–D8). The GitHub organisation moved from `menloresearch` to `asimovinc`; the old
links redirect and the pinned commits are the same. On 2026-10-21 `asimov-1` and
`menlo-sdk` were still at the pinned revisions; `humanoid-policy-viewer` was at `a90090b`, three
commits past our pin (its asimov checkpoint and `env.yaml` unchanged, `main.js` and other runtime
files changed), and `cyclotron` at `870c161`. On 2026-11-18 `asimov-1` main (`43aa368`) was pinned
as a third revision for its newer 25-DOF and 27-DOF simulation models (neck joints and gripper,
display only); the walking physics and the CAD stay on their own pins. On 2026-12-22 its main
(`844a6e6`) was pinned for the cable lists and the power board, nothing else.

## Pinned sources

| Id | Source | Revision | Used for |
| --- | --- | --- | --- |
| `asimov-1@main` | https://github.com/menloresearch/asimov-1 | `f71f3fe87ddfa6b7aac2a5cddeaad5dbbc19cca7` (2026-10-06) | Full-body CAD assembly `mechanical/ASV1/FullBodyAssembly/Asimov_1.STEP` (520 MB, LFS; SHA-256 `35903b20…`), part CAD, wiring tables, licences |
| `asimov-1@viewer-submodule` | same repository | `35ae7b3581ce36762bfddb00b8fc5e7c957ee7fa` (2026-09-28) | Simulation model `sim-model/` (MJCF `asimov_1.xml`, URDF, 25 STL meshes): the exact revision the policy viewer uses. `sim-model/` is byte-identical at `f71f3fe`. |
| `humanoid-policy-viewer` | https://github.com/menloresearch/humanoid-policy-viewer | `0c2107805ec2a82c2788b7e2fdd06c7aaa8e18a8` (2026-10-06) | Walking policy checkpoint `asimov/model_aug_18_1` (ONNX), its training `env.yaml`, the reference policy JSON, the browser control loop, dependency lock |
| `cyclotron` | https://github.com/menloresearch/cyclotron | `d970f0633a8794506b6f2bc897eba8c4e04e1e63` | Training framework, referenced only (not installed or run) |
| `menlo-sdk` | https://github.com/menloresearch/menlo-sdk | `7683801135a39c5881701646119e83397274c3db` (2026-10-12) | Read-only review only (not installed, never connected): firmware facts quoted in `docs/SDK_REVIEW.md` and `docs/DISCREPANCIES.md` (Apache-2.0) |
| `docs.asimov.inc` | https://docs.asimov.inc (full-text export `llms-full.txt`; docs.menlo.ai redirects here) | SHA-256 `8608dc75…` (retrieved 2026-12-22; earlier pins `7c7ac81c…`, 2026-10-21, and `ce14167f…`, 2026-10-09) | Assembly steps, preparation pages (battery, RPU, head), part organisation, joint and actuator tables, ankle mechanism mapping (the Mechanical System Tour page carries Menlo's "update in progress" notice, see D1) |
| `asimov-1@sim-variants` | same repository | `43aa368adebcce099c3d80d33b37df68b6d48bf1` (2026-11-04) | `sim-model/asimov_1_25dof` (neck joints) and `sim-model/asimov_1_27dof` (wrist pitch, grippers), MJCF and all their STL meshes. Display only: the neck in the joint explorer and the gripper bench. TEST and the policy stay on `35ae7b3`. |
| `asimov-1@wiring` | https://github.com/asimovinc/asimov-1 | `844a6e625fb89bb0abe45617a141c32793efdbc1` (2026-12-14) | `electrical/wiring/motor-wires.csv` and `misc-wires.csv` (ends, lengths, connectors) and the power board's KiCad layout (where its ports are) |

## Maintainer-supplied material

| Item | SHA-256 | Use |
| --- | --- | --- |
| `Asimov 1 - Bill of Materials.xlsx` (BOM-ASV1-001, "Public Release V1.1 – 2026") | `5aedfcf9…` | Facts extracted with sheet and row ids into `src/data/bom.json`; the workbook is not redistributed (see LICENSES.md: REVIEW) |
| Three lab screenshots | `399c9f62…`, `8abf31d3…`, `f3aa74bc…` | Appearance reference for the original workshop scene and the shell hue; not shipped |

## How each kind of value is labelled in the app

| Label | Meaning | Typical source |
| --- | --- | --- |
| SOURCE SPEC | Stated by Menlo | docs.asimov.inc tables and steps, BOM rows, the CAD's part identity |
| SIM VALUE | A value of the simulation model or policy configuration | MJCF, `env.yaml`, the operative policy contract |
| CAD DERIVED | Measured on the published CAD by this project | Ankle linkage geometry, lever ratios |
| APPROXIMATION | A simplified model valid in a stated range | The ankle linkage (rigid links, ideal joints) |
| ILLUSTRATIVE | Shown to explain; not specified by any source | Materials without a BOM finish, workshop props |
| CONCEPT | From concept material, not Asimov 1 | Not used in this version |
| UNVERIFIED | Could not be checked against a primary source | Used when a value cannot be traced |

## Derived data files and how to rebuild them

| File | Tool | Inputs |
| --- | --- | --- |
| `src/data/kinematics.json`, `public/sim/asimov_1.physics.xml` | `tools/build-sim.mjs` (MuJoCo 3.3.8 in Node) | MJCF at `35ae7b3` |
| `public/robot/sim-links.glb` | `tools/build-sim-links.mjs`, then `npm run robot:compress` | STL meshes at `35ae7b3` |
| `public/robot/asimov-cad.glb`, `public/robot/parts.json` | `tools/cad/step-index.mjs` → `assembly.mjs` → `tessellate.mjs` → `register.mjs` → `tools/build-robot.mjs` → `npm run robot:compress` | STEP at `f71f3fe`, MJCF, BOM, docs assembly steps |
| `src/data/bom.json` | `tools/build-bom.py` (`python3 -I`) | BOM workbook |
| `src/data/assembly.json`, `src/data/lessons.json` | `tools/build-assembly.mjs`, `tools/build-lessons.mjs` (threadlocker per bolt line: `lock`) | docs export, `parts.json` |
| `src/data/kit.json`, `public/robot/lay.json` | `tools/build-kit.mjs` | docs export (module checklists), `lessons.json`, shipped CAD mesh |
| `src/data/wiring.json` | `npm run wiring` (`tools/build-wiring.mjs`) | cable lists and power board at `844a6e6`, `lessons.json`, shipped CAD mesh |
| `src/data/song.json`, `public/audio/jingle-bolts.mp3` | `python3 tools/render-song.py` (numpy, scipy, lame) | none: the song is computed |
| `src/data/joint-specs.json` | `tools/build-joint-specs.mjs` | docs export |
| `src/data/ankle-linkage.json` | `tools/measure-ankle.mjs` | tessellated CAD, registration, kinematics |
| `public/policy/model_aug_18_1/*` | `tools/build-policy.mjs` (runs the viewer's own env.yaml parser) | checkpoint and `env.yaml` at `0c21078` |
| `src/data/neck.json`, `src/data/gripper.json`, `public/robot/gripper.glb` | `npm run robot:variants` (`tools/build-sim-variants.mjs`, MuJoCo 3.3.8 in Node; the gripper subtree is compiled on its own because the full 27-DOF model is too large for mujoco-js) | MJCF and STL meshes at `43aa368` |

The intermediate CAD cache (`tools/.cache/cad/`, about 200 MB) and the reference cache
(`.reference-cache/`) are not part of the repository; the tools rebuild them from the pins.

### How the cables are drawn

The lists give each cable's two ends, length and connectors (**SOURCE SPEC**); the manual gives the
step. The sockets on the actuators are found on the CAD mesh (**CAD DERIVED**) and the ports of the
power board come from its layout. The way between them is not documented: `tools/route.mjs` looks for
a short path through the inside of the shells, and no path is drawn longer than its cable
(**APPROXIMATION**). The app says so next to the cables.

### Thigh cap display correction (2026-10-21)

The pinned assembly has eight nearly spherical torus surfaces across housings
`500_04C`, `500_14C`, `600_04C` and `600_14C`. Their −0.000137970042855 mm major
radius causes incorrect trim tessellation. `tools/cad/display-surfaces.mjs`
conditions only near-zero-major-radius tori to their spherical limit before
tessellation. This is a **CAD DERIVED display-only APPROXIMATION**, with maximum
surface displacement 0.138 micrometres. Original source files, hashes, trim edges
and registration stay intact. `parts.json` records each changed source entity and
radius in `displaySurfaceCorrections`. See [the investigation](THIGH_MESH_FIX.md)
for numerical evidence, scope, rebuild commands and limitations.
