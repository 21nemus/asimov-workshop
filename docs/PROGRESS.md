# ASIMOV WORKSHOP: progress log

Running record so another session can continue without the chat history.
Newest entries at the top of each section.

## BUILD for a new owner, guided tour, song (2026-12-22)

Asked for by the maintainer: make BUILD useful for someone with a kit in front of them, show the
cables, renew the tour, and add a Christmas song with a visible play button.

- **Sections of BUILD** (`src/build/section.ts`): before, kit, steps, cables, after. Deep links
  `#build/<section>` and `#build/<module>/<step>`.
- **Your kit**: 250 items on 8 sheets, from the manual's module checklists (`src/data/kit.json`).
  146 parts and actuators count towards "found"; bolts and cables have ticks but do not count.
  Ticks stay in the browser. Save and print make a list of what is missing.
- **Cables**: 34 cables, 41 leads, from Asimov's open lists. Ends, lengths and connectors are the
  lists'; the paths are this project's approximation and say so (`docs/SOURCES.md`).
- **Steps**: bolts at one scale with hex key and threadlocker, tips and warnings from the manual in
  our own words, the step's cables. A part number in a text lights the part up, also where the CAD
  still uses the older name (`partsIn` in `guide.ts`).
- **Before / After you build**: what the manual asks for around the build, up to standing in the
  gantry. Nothing here connects to a robot.
- **Tour**: nine scenes, about 95 s: robot, kit, left leg going together, cables, gantry, ankle,
  gripper, walk and push, skins. Physics runs live in it; TEST finds its own state unchanged after.
- **Song** "Jingle Bolts": 78 s, computed by `tools/render-song.py`, fetched on the first press.

Checked: 97 tests, 95 pass, 2 skipped (need the CAD and viewer files of `.reference-cache/`).
Layouts at 1280x800, 390x844 and 844x390; the tour with keyboard and with reduced motion; a lost
and restored WebGL context gives the same picture. The tour in real time ran at 57 to 60 fps per
scene in one 1280x800 window at pixel ratio 1. Not checked: a real phone, a high-resolution window
at speed, the song by ear (levels and timing were measured only).

Known: the gripper page can show 30.4 and 30.5 degrees for the same position (slider rounding).

## Three more skins: snowman, dinosaur, mechanic (2026-12-22)

Chosen by the maintainer (the astronaut idea was swapped for the snowman). Same rules as below:
EXPLORE and TEST only, display only, ILLUSTRATIVE. Deep links `#explore/<skin>` and `#test/<skin>`
with `snowman`, `dinosaur`, `mechanic`.

- `suit.ts` holds what all full suits share (limb cuts, mittens, gloves, patches, stitching, straps,
  rounded blocks). Santa now uses it too, with the same triangle count as before.
- Snowman: the lowest piece of coal in the smile is the robot's own camera, seen through a hole in
  the snow.
- Dinosaur: the tail is bent in the vertex shader (`wagging` in `fabrics.ts`), its shadow with it.
  The swing comes from how far one knee is ahead of the other, through two springs. It hangs still
  with reduced motion.
- Mechanic: denim, flannel and tools are drawn here; the badge is a plain gear, no maker's mark.
- `Costume.shell()` declares free shapes that must clear the robot (seat, hood, cap, snowballs), so
  the tests check those as well as the fitted garments.
- A new test measures the signed volume of every closed piece, because an inside-out piece still
  looks almost right: it caught the tail, the straps and the back plates.

Checked: 74 tests, 72 pass, 2 skipped (need `.reference-cache/`); type-check and production build
pass; all five skins switched in the production build without console errors; layouts at 1280x800,
390x844 and 844x390; the simulation state with each new skin is bit-identical to a run without one
at every common time up to 6.6 s. Not checked: a real phone.

## BUILD follows the current manual (2026-12-22)

Asimov's manual moved to docs.asimov.inc in a new layout. The export was re-pinned (`8608dc75…`) and
`tools/build-assembly.mjs` rewritten for it; `tools/build-lessons.mjs` now matches parts first and
bolts second, over all modules. What changed for a builder: `docs/DISCREPANCIES.md` D4 to D8.

- All 1,184 CAD parts belong to a documented step; 110 of 112 bolt lines match in size and count.
- The step card lists tools with the bolts they are for, and items the CAD does not contain (shoes,
  WAGO connectors, wire) by name only. Battery, RPU and head unit arrive whole and link their page.
- Three steps done from behind are shown from behind (`STEP_VIEWS` in `src/build/build-plan.ts`).
- The rest of `.reference-cache/` (CAD, simulation models, viewer) is not on this machine any more:
  `npm run sources:fetch` restores it. Two tests skip without it.

## Skins: Santa and Christmas tree (2026-12-22)

Two costumes for the display robot, worn in EXPLORE and TEST only (picker in both panels, deep
links `#explore/santa`, `#explore/tree`, `#test/santa`, `#test/tree`). Code in `src/skins/`:

- `fit.ts` cuts each garment on the robot's own CAD surface: the convex hull of the body's
  cross-section at each level, plus ease, smoothed outwards only. `sewing.ts` turns fits into
  cloth, fur, ropes and knots; `fabrics.ts` draws every texture on a canvas. No external assets.
- `costume.ts` hangs the pieces on the display rig's bodies, so they follow any pose. Coat
  tails, fir tiers, beard, sack and the hat's tail lag on small springs (off with reduced motion).
- `wardrobe.ts` loads a costume on first use, shows it only where `wornIn(mode)`, dims the
  workshop for the tree and stops clicks reaching parts under the cloth.

Display only: no mass, no collisions, not part of the simulation or the policy's observations.
The picker says so and carries the ILLUSTRATIVE stamp. `tests/skins.test.ts` cuts both costumes on
the shipped CAD and checks that every fitted garment encloses the surface it covers, that nothing
reaches below the soles, and the triangle and memory budget.

## Thigh housing fix approved (2026-10-21)

Developed on `fix/build-thigh-housing-mesh`, based on `b2ba334`. The maintainer
reviewed the local preview and approved merging and pushing the fix to `main`.
Deployment remains manual. The repository is now public (the October 9 snapshot
below is historical).

Reproduced the left BUILD step 6 shards in dev and production. Parts are `600_14C`
and `600_04C`, not `600_08C`. Root cause: near-zero-major-radius torus caps in the
pinned STEP produce incorrect trim tessellation in occt-import-js. Added guarded,
display-only spherical conditioning with a 0.138-micrometre surface-error bound.
Exactly four housing products (eight surfaces, including the right-leg pair)
regenerated. Original CAD, pins, part identities, registration and simulation
remain unchanged. Per-part corrections are recorded in `parts.json`.

52 tests pass, TypeScript and production build pass, 62 source hashes match.
Browser checks include both housing picks, neighbouring BUILD steps, full robot,
explode, section, TEST initialization and WATCH through its end card. The CAD
asset is 6,980 bytes smaller. See [THIGH_MESH_FIX.md](THIGH_MESH_FIX.md) for exact
evidence, before/after images, rebuild commands, remaining CAD seam issues and
the changed-file list. Next: run the manual Pages workflow when ready to deploy.

## Where things are (2026-10-09, end of session)

Project folder: `3d_visuals/asimov-lab/`, its own git repository (branch `main`), excluded from
the parent `3d_visuals` repository through the parent's `.git/info/exclude`. Dev server: `npx vite --port 5180`
run from a shell in the background (the shared `.claude/launch.json` is not edited; the browser
pane's preview tool reads that shared file, so it cannot start this project). The upstream
viewer baseline runs from `.reference-cache/viewer` on port 5182.

GitHub: private repo `21nemus/asimov-workshop` (branch `main`). Deployment is manual only:
`.github/workflows/pages.yml` has no push trigger while release blockers are open.

All four areas and the tour work in dev and in the production build. `npm test`: 42 pass.
`npm run build`: clean, 25 MB `dist/`. Docs complete: README, SOURCES, LICENSES, DISCREPANCIES,
ARCHITECTURE, TEST_REPORT, this file.

### Done
- **App shell**: modes EXPLORE / BUILD / UNDERSTAND / TEST / WATCH, deep links (`#build/left-leg%2F03`,
  `#understand/ankle`, `#understand/ankle-right`, `#test`, `#watch`), keyboard (B U T W, Esc, mode
  keys; controls release focus after pointer clicks so shortcuts keep working), picking, hover,
  highlight layers, panel-aware framing (pure frustum shift) and portrait shot pull-back,
  pose blending, robot mount (display transform), part finder, Copy link.
- **TEST**: live policy, defined push with full record, BASELINE / REDUCED-FRICTION surface,
  freeze with joint torque table, fall into DAMP shown honestly, test-lane end pause, failure
  state with Try again.
- **BUILD**: six modules from the docs lessons (left leg polished), in place, outlines, flights,
  step cards, local progress. Shared logic in `src/build/build-plan.ts`.
- **UNDERSTAND**: explode, section, hardware CAD vs MJCF link meshes and collision shapes, joint
  explorer (sim vs docs range, actuator, env.yaml torque), mass/height/DOF facts.
- **Ankle microscope**: either ankle moves to the **mechanism bench** (clamp stand on the ankle
  bench; `understand/ankle-bench.ts`), linkage posed from the exact closure, labels, motions,
  live comparison with Menlo's small-angle rule, sources drawer.
- **WATCH**: about 62 s plus the live TEST beat: reveal orbit, explode, left leg in 14 steps with
  the documented step 9 cable (ankle actuators IDs 5 and 6), ankle on the bench, "Assembly view
  complete. Initializing physics model.", baseline scenario tick for tick with controller state
  and a slow-motion label if the device falls behind, outcome read from the simulation, end card
  (Explore, Build, Microscope, TEST, Sources; Support only if configured).
- **Art pass**: two-tone walls, rim light, frosted glass, whiteboard, moved stands, contact
  shadows, vignette. **Assets**: meshopt filter encoding (`npm run robot:compress`): CAD 10.5 ->
  7.3 MB, sim links 4.8 -> 1.3 MB. ONNX Runtime moved out of the app bundle (tests only).
- **Support**: `src/config/support.ts`, disabled and empty, guarded renderer, tests.
- **Licences**: `LICENSE` (MIT, original code), `public/licenses/` full texts, register.

### Gripper bench and moving neck (2026-11-18)
Menlo's `asimov-1` main (`43aa368`) added two simulation models: 25-DOF (neck joints) and 27-DOF
(fixed base, wrist pitch, a parallel gripper per hand). Pinned as `asimov-1@sim-variants` (133
hashed files); `npm run robot:variants` builds `src/data/neck.json`, `src/data/gripper.json` and
`public/robot/gripper.glb`. Display only; TEST, the policy and the CAD keep their pins.
- **Neck**: the 25-DOF neck bodies match our rig to 0.01 mm, so Menlo's neck yaw (z, ±1.57) and
  pitch (−y, −0.34 to 0.40) are display-only rig joints (`NECK_HINGES`, qposadr −1, never moved by
  a physics qpos; `PoseDriver.display()` returns them to rest). Joint explorer: Neck group, both
  ranges, firmware IDs, "not driven by the walking policy". TEST's freeze inspector ignores them.
- **Gripper bench** (`#understand/gripper`, `src/understand/gripper-bench.ts`): the right gripper on
  a post on the assembly bench's mat. One motor (driver 0 to 0.886 rad, ±1.47 N·m ctrlrange), five
  joints tied at ±1 (MJCF equality constraints, applied exactly), jaw gap 0 to 65.1 mm from the
  finger meshes, jaw tilt at most 2e-6°. Labelled simulation model only (R4); the 27-DOF arm differs
  from our robot's (G6), so the gripper is not on the wrist.
- The full 27-DOF model runs mujoco-js out of memory (two 195,000-triangle meshes); the tool
  compiles the right-gripper subtree copied verbatim instead.
- New discrepancies: J6 (neck pitch range), J7 (wrist yaw half range), G6 (newer body geometry),
  R4 (gripper hardware unpublished); R1 resolved upstream.
- Checked in the browser: gripper bench opens, motions and readout exact under fixed frames
  (closed 0.0 mm, open 65.1 mm), neck yaw 0.8 rad turns the head 0.8 rad and resets on TEST.
- **Later the same day**: gripper colours follow Menlo's published videos of the gripper on
  Asimov 1 (black housing and linkage, orange fingers; ILLUSTRATIVE, cited in the gripper's
  sources). The joint explorer no longer draws the selected joint's axis line: drawn without depth
  test, it cut across the face for the neck joints and read as a glitch. The highlight of the
  moving parts stays.
- **Hugging Face Space fix**: on the (private) static Space, TEST failed with "Failed to fetch
  dynamically imported module". The Space redirects large files (the 10.8 MB MuJoCo chunk, stored
  in Xet) to its CDN; a module's base URL is its final URL, so the bundled chunk's relative import
  of `./index-….js` resolved on the CDN and got 403. mujoco-js's own file is self-contained
  (WebAssembly embedded), so it now ships unbundled and byte-identical to the package
  (`src/simulation/mujoco-url.ts`, `?url`) and loads by absolute URL. Checked: production build
  and dev server run the policy live; tests unchanged (they pass their own loader).

### Simulation model view fixed; promo video (2026-10-21)
UNDERSTAND's "Simulation model" drew Menlo's MJCF links 10 to 25 times too large since v1: the
compressed `sim-links.glb` keeps each mesh's dequantisation scale on its node and the view dropped
it. Fixed in `src/understand/node-mesh.ts` with a regression test (see TEST_REPORT, Correction).
A 45 s silent promo video (1920x1080) was recorded from the dev build by a frame-stepped
headless-Chrome director: `tools/.cache/video/` (git-ignored) holds `record.mjs`, `director.js`
and `asimov-workshop.mp4`. Re-render with `node tools/.cache/video/record.mjs` while
`npx vite --port 5180` runs, then encode with ffmpeg (see the MP4 notes in that folder's scripts).

### SDK text changes, X links, repository link (2026-10-21)
Maintainer tested locally ("working well") and approved the four SDK text changes (see
`docs/SDK_REVIEW.md`, Status) and pushing the SDK review and docs re-pin commits (pushed). Added: X links
(@21nemus, @asimovinc) bottom right beside the nav on screens 1100 px and wider, under the brand
on narrower screens and phones, hidden during the tour (`src/config/links.ts`); a "This project"
card in Sources with the repository and both X accounts. Checked at 1280x800, 1024x768, 390x844
and 844x390.

### Docs re-pin (2026-10-21)
Menlo relaunched the User Manual (announced 2026-10-19). The docs export was re-pinned
(`7c7ac81c…`, retrieved 2026-10-21T07:54:44Z; the 2026-10-09 export and its page split are kept
in `.reference-cache/docs@2026-10-09/` for diffing) and `assembly.json`, `lessons.json` and
`joint-specs.json` regenerated. Effect: joint table and ankle limits identical; five final steps
renamed "… Verification"; torso Step 11 "Torso Verification" added (video only, no parts); two
cables and two WAGO connectors added to torso steps 3 and 4. Menlo now flags the Mechanical System
Tour page (our joint-table source) as partly outdated. Details: `docs/DISCREPANCIES.md` D1–D3.
`tools/build-assembly.mjs` now takes step group labels from the docs index titles ("+" and "&"
written as "and") instead of the URL slugs, because Menlo renamed groups without changing URLs.
BUILD checked in the browser: torso shows 11 steps, Step 11 is the module-complete step.
Same day: `asimov-1` and `menlo-sdk` unchanged; the viewer is now at `a90090b` (re-verification
target for the open parity item).

### SDK review (2026-10-12, read-only)
`docs/SDK_REVIEW.md`: Menlo's Python SDK (`menlo-sdk@7683801`, Apache-2.0) compared with the
workshop. Nothing installed or connected. Key facts: firmware ankle constants 2.02 / 0.8 confirm our
CAD levers; firmware caps walking at 0.4 m/s (our TEST preset is 0.5); real falls latch a limp DAMP;
25 firmware actuators vs our 23 joints (name map in the review). Proposed text changes and the
future Real Robot Replay were awaiting approval; the four text changes were approved and shipped on
2026-10-21 (see below); the Real Robot Replay still needs approval. The viewer moved past our pin
(`e115f35`, main.js rewritten): re-verify before claiming parity with the latest viewer.

### Next (in order)
1. Decisions needed from the maintainer (see the final report and LICENSES.md "REVIEW"): BOM
   redistribution, sim-model licence reading, docs-derived data, repository and licence setup.
2. Real-device pass (iPhone, Android, iPad; Safari, Firefox), touch interaction, reduced motion
   in an emulated browser, a forced mesh-download failure.
3. Workshop art, second pass: ambient occlusion or baked contact for props, more set dressing
   on the left wall and lockers; a lighter mesh tier for phones (load time).
4. BUILD route polish for torso and head: of 95 documented torso fasteners, 31 are placed from
   the CAD (16 in exactly matching groups); several groups are not modelled in the CAD at all.
5. Release: README screenshots from `tools/.cache/captures/`, a social preview, GitHub Pages
   workflow (needs permission).

## Key findings to carry forward
- Policy contract and operative values: see `docs/DISCREPANCIES.md` (env.yaml wins over the
  reference JSON fallbacks; viewer applies no env.yaml armature/friction).
- **Correction**: the earlier "ankle pivot 6.2 mm lower in CAD" compared the cross block's box
  centre with the MJCF joint. The fitted bore axes put the CAD pitch axis 1.2 mm above and 1.5 mm
  in front of the MJCF one, and the roll axis 1.3 mm above; the MJCF's 10 mm pitch-to-roll axis
  offset matches the CAD's 10.0 mm.
- Docs ankle actuator rows (IDs 5/6, 11/12) carry joint-space values: 145.4 (pitch) and 57.6
  (roll) N·m peak, reproduced by the CAD lever ratios. The rated 40/17 are not reproduced by
  2 x 12 N·m through the levers (48.5/19.2); unresolved.
- Hardware vs simulation geometry (CAD vs MJCF): knee axis 23.6 mm higher in CAD; thigh 246.4 vs
  270.0 mm; shank 302.2 vs 272.3 mm. Head ~40 mm lower and further back in CAD.
- The MJCF visual meshes group some parts differently from the hardware (knee side plates with
  the thigh); the foot mesh comes from a different foot CAD ("friend's CAD" comment in MJCF).

## Gotchas
- Quantised glTF meshes carry a dequantisation scale in their node matrix: per-part offsets are
  divided by `length(modelMatrix[0].xyz)` in the shader so they stay in body-frame metres.
- World positions computed right after load need `updateWorldMatrix(true, ...)` (parents
  included); the MuJoCo frame group has not been rendered yet on a deep-link load.
- GLTFLoader strips dots from node names (`IMU_ORIGIN.STL` -> `IMU_ORIGINSTL`).
- The in-app browser pane may be hidden: no animation frames then. Drive the app with
  `__asimov.stage.manualFrames(n)` and save frames with `__asimov.capture(name)` (dev only).
- `weld()` in `tools/mesh-utils.mjs` treats input as a triangle soup unless an index is passed.
- meshoptimizer simplify needs `Permissive` on per-face CAD tessellations, else it stalls.
- Tessellated CAD products are in millimetres; registration `local` transforms take metres.
- Running `tools/cad/register.mjs` takes ~1.5 min; `tessellate.mjs` caches per product.
