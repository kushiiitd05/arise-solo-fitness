# Native client inspection and progression design

Inspected 1 December 2026 on an Apple Silicon Mac. This extends the earlier [public website inspection](REFERENCE_MAP.md). It is static inspection of downloaded Windows packages: no Windows executable or game account session was run.

## Verified download chain

The official PC-play link on [Netmarble's website](https://sololeveling.netmarble.com/en/pcplay) supplies an NSIS bootstrap. Its embedded download path leads to the common Netmarble launcher. The launcher's shipped JavaScript describes anonymous game/build metadata requests; those requests supplied the client manifest. Only public download metadata was requested.

| Package | Bytes | SHA256 |
| --- | ---: | --- |
| Solo Leveling bootstrap | 260,216 | `e8ca8fa665c4db5200cb303b012d0c667352295c097a7675bea45b954ca69040` |
| Netmarble launcher 1.8.0 | 297,219,848 | `606d9aabc64efa06474281c41199affe44761c683c5ad20755ccfa9e27fb2873` |
| Solo Leveling:ARISE client 1.5.26 | 523,118,325 | `8a67532d130445ab494b562cbef8c78e683b7435e54beb8444761f2dbe016099` |

The client ZIP's MD5, `4a6e16125cc2b0934f2a6f2009ec5adb`, matched the build manifest. The package has 136 entries and approximately 922 MB expanded. This is the packaged client, not all subsequently downloaded game content. Research copies and extracted proprietary files stay outside this repository.

## What was observed

- The common launcher is an Electron/Vue application. Its ASAR was unpacked for targeted source inspection. The launcher checks downloaded fragments before extraction.
- The actual game uses Unity, with IL2CPP metadata version 31. The bundled catalogue identifies Unity `2021.3.57f2`; Addressables settings identify `1.21.2` and `StandaloneWindows64`.
- A UnityFS catalogue contains a 30,094,107-byte JSON TextAsset. It lists **337,203 internal asset identifiers**, including **74,024 bundle references**, 52,939 prefab references, 47,515 playable references, 9,852 animation references and 67,220 WAV references. These are catalogue entries, not counts of downloaded images, characters or unique animations.
- Linked types include `NGame.AccountLevelUpPage`, `NGame.BattleClassLevelUpPopupPage`, reward pages, `AnimatorStateMachineHandler` and `NGame.BattleUINPCMenu`. Metadata names also include behavior-tree and character-AI pattern types.
- The packaged `data.unity3d` boot bundle was also parsed: 44,856 objects, including 50 animation clips, 14 animator controllers, 1,495 sprites and 11 audio clips. Its audio mixer names include Master, Music, SFX, UI, Dialogue, Ambience, Impact and System. This confirms separate audio categories, without copying audio into the app.

Some boot-bundle clips provide measured serialized time ranges:

| Clip | Serialized duration |
| --- | ---: |
| `HudHunterBtnSelectAnimation` | 0.400 s |
| `UI_CommonUIVerticalTabMenu_Animation` | 0.500 s |
| `UI_ToastPopup_Start_Animation` | 0.417 s |
| `UI_ToastPopup_End_Animation` | 0.250 s |
| `SeasonPassStepReward_Received` | 1.250 s |

These are clip time ranges, not observed runtime durations: controller speed, transitions and interruption can change playback. The metadata-only [evidence file](reference/native-client-evidence.json) preserves counts and selected measurements.

Relevant catalogue basenames include:

```text
AccountLevelUpPage.prefab
_Fx_MainPCLevelUpPage_Main.prefab
_Fx_MainPCLevelUpPage_Triangle.prefab
UI_AccountLevelUp_MainGroup_Animation.anim
UI_AccountLevelUp_RewardGroup_Animation.anim
UI_AccountLevelupPage_End_Animation.anim
UI_AccountLevelupPage_Start_GateReward_Animation.anim
UI_AccountLevelupPage_Start_NoGateReward_Animation.anim
UI_EXPLevelUp_Animation.anim
```

## Interpretation and limits

**Supported inference:** progression presentation is split into reusable pages, reward groups, entry/exit animation clips and conditional gate-reward variants. The playable, controller and AI type references suggest a data-driven presentation and NPC architecture.

**Unknown:** the level-up clips' durations, runtime easing, scene composition, audio timing, NPC state transitions and combat formulas. Referenced remote bundles were not downloaded; catalogue names do not reveal their full contents. Placeholder paths such as `#P/#3/...` are not public asset URLs. No gameplay API or authorization contract was tested.

This work does not port the Windows game to macOS. It provides evidence for original browser-game design choices.

## Adaptation in this app

| Native evidence | Original fitness implementation |
| --- | --- |
| Separate XP and level-up elements | Saved XP fills across crossed levels, then a level/stat-point summary |
| Separate reward-group animation | Workout XP and daily reward appear as distinct contributions |
| Conditional reward entry variants | Daily-clear, chapter and rank-trial notices reflect the actual saved transition |
| Separate start/end presentation | Skippable result, immediate reduced-motion result, return to mission control |

`progressionReceipt.ts` captures immutable before/after snapshots, verifies bar traversal against the saved XP change and bounds long presentations. `ProgressionSequence.tsx` only reads that receipt. It cannot dispatch XP, change rank, unlock chapters or call a reward endpoint. The cloud path waits for saved totals; the demo computes its workout and daily reward together. Chapter ceremonies open after the workout closes.

The 650 ms bar fill and 850 ms step interval are our own timing choices, not measurements from the native game. Confirmation and level-up cues are synthesized with Web Audio. A persisted sound switch mutes active and subsequent notes. Reduced motion skips the XP sequence.

The archive uses 57 official promotional character records, 17 app shadow records and eight original fitness arcs. The 114 compressed character images have per-file provenance in `public/art/hunters/sources.json`. Native game bundles, extracted audio, full copyrighted chapters and proprietary launcher source are not shipped.

## Follow-up: movement, NPCs, reading rewards and a Mac client

Research date: 1 December 2026. These are observations and proposed next steps, not completed gameplay features or a completed Mac port.

### Additional native evidence

All 14 boot-bundle AnimatorControllers were inspected. Names include `HudHunterBtnSelectAnimator`, `UI_ToastPopup_Animator`, `UI_Fx_LongTouchGauge_Animator`, `LobbyStageSelectPage` and `SeasonPassStepReward_Receive`. The hunter-button controller includes `DefaultNothing`, `Select`, `Unselect` and named transitions between them. The default button controllers include Normal, Highlighted, Pressed, Selected and Disabled states. This is direct evidence of state-based UI presentation, not merely suggestive animation filenames.

The packaged MonoScript records include `CharMonster`, `CharAiActionPatternData`, `CharAiSearchPatternData`, `NpcAnimationControl`, `ShadowCorps` and `ShadowCorpsInfo`. A bounded name search selected 103 monster/combat/shadow-related script references. No matching serialized instance of the selected AI-pattern, monster, NPC-animation or shadow-info types was found in the inspected boot bundle. Their combat rules and transitions therefore remain unknown.

The catalogue's 6,216 FBX references include `BlackShadowRazan_A.FBX`, `Ch0_SungJinWoo_With2NPC.fbx` and character/skill-specific doll models. References are not downloaded models. Together with Unity/IL2CPP evidence, they support a model-and-animation pipeline; they do not establish exactly which art tools or artist workflow Netmarble used.

The practical workflow for our own assets is concept/reference drawings → model or layered sprite → skeleton and skin weights → animation clips → state machine → AI decisions → sound/VFX feedback. Unity documents [model import](https://docs.unity3d.com/2021.3/Documentation/Manual/ImportingModelFiles.html), [skinned meshes](https://docs.unity3d.com/2021.3/Documentation/Manual/class-SkinnedMeshRenderer.html) and [animation controllers](https://docs.unity3d.com/2021.3/Documentation/Manual/AnimationOverview.html). [2D skeletal animation](https://docs.unity3d.com/Packages/com.unity.2d.animation@9.0/manual/index.html) is an alternative for layered illustrated figures. A single flat panel does not contain the hidden geometry, joints or all viewing angles required for a finished 3D NPC.

### Reading rewards: findings

Chrome inspection used the public series index and its visible chapter search; comic panels were not fetched. The current [Comix series index](https://comix.to/title/emqg8-solo-leveling) displays multiple releases for one chapter number. Its visible search for chapter 1 includes the app's existing `/6673471-chapter-1`; chapter 2 includes `/6673517-chapter-2` alongside other releases. These are observed links, not a confirmed same-edition pair. Page IDs cannot be incremented to obtain the next chapter.

The page requests `/api/v1/manga/emqg8/chapters` with pagination, order and chapter-number search parameters. The network response is wrapped in an opaque `e` field; the browser renders the public listing. This was not treated as a stable integration API, and no decoding or protection bypass was attempted. A production resolver needs a supported source contract or curated verified metadata. The licensed [Tappytoon edition](https://www.tappytoon.com/en/book/solo-leveling-official?tab=chapters) is another source option.

Repository issues found:

- `chapterService.ts` maps only chapters 0 and 1; later URLs are guessed. Its level-derived unlock list is not the persisted unlock counter.
- `Reader.tsx` contains three fitness archive entries and clamps subsequent chapter IDs to the third entry. `initialState.chapters` has four entries; the training codex has eight separate fitness arcs. These are different content sequences.
- Dashboard's SYSTEM_LOGS handler accepts only URLs containing `comix.to`, while current initial-state chapter links point to Netmarble. Valid current links are therefore rejected by that handler.
- The chapter unlock logic currently caps the legacy sequence at four. Supporting a long manhwa reward sequence requires a versioned catalogue and migration, not changing a display label to “200.”

Proposed model: keep `fitness_arc_id`, `story_chapter_key`, source/edition, chapter number, external release ID, verified URL, `unlocked_at`, `opened_at` and `read_at` separate. Store release variants separately so a replacement URL does not erase progress. Unlocks are server-confirmed milestones with unique event IDs; retries and two devices must not unlock twice. Opening a link does not prove the chapter was read: external-tab reading position is not observable by this app. Start with an explicit “mark read” action and a resume link.

### Recommended implementation order

| Phase | Concrete outcome | Acceptance check |
| --- | --- | --- |
| 1. Reading foundations and identity | One content catalogue; verified chapter URLs; working current archive links; separate earned/opened/read states; original ARISE mark | Missing source never fabricates a URL; retries unlock once; a changed URL preserves reading progress; logo readable at small icon sizes |
| 2. One complete encounter | One gate, one enemy, automatic locomotion/attack/hit/recovery/defeat states driven by fitness events, reward, shadow eligibility and chapter unlock | Finish one encounter from prescribed fitness input to saved reward; animations never grant rewards; keyboard/touch fitness logging and reduced-motion paths work |
| 3. Shadow team and bestiary | Proposed three-slot squad, distinct support skills/cooldowns, enemy telegraphs, phase changes, extraction requirements | Roles affect an encounter; only eligible defeated enemies become candidates; confirmed owned shadows survive reload |
| 4. Mac shell and shared sync | Tauri desktop client using shared React/game contracts; local cache and pending-event queue; shared hosted API | Two-device and offline/reconnect tests show no lost progress, duplicate XP or duplicate extraction |
| 5. Expand content | More biomes/enemy families, challenge variants, shadow promotions and sourced story links | Each addition has its own behaviour and progression reason, rather than adding a portrait with an identical action |

The first encounter should use original or appropriately licensed animation assets. For a faster first version, use layered 2D/2.5D figures and deliberate anticipation, hit response, particles and sound. Full 3D requires actual models, rigs, clips and camera/collision work. The existing 57 promotional portraits are a character archive, not 57 playable rigged characters.

Suggested monster behaviour is our own design: idle → approach → telegraph → attack → recover, with interrupt/stagger/death paths. Suggested shadow roles include a front-line guard, a fast finisher and an area-support caster. Canonical story identity, native-game adaptation and this app's balancing values should be separate fields; existing roster chapter labels and classifications need a source audit before becoming story progression rules.

### Mac and synchronization recommendation

Use Tauri 2's Rust host with a reusable React client and hosted Next.js/Supabase APIs. [Tauri's Next.js guide](https://v2.tauri.app/start/frontend/nextjs/) requires a static frontend; our authenticated POST routes cannot be bundled as a static export. Centralize the API base URL and authentication transport, and share gameplay types/components between the web client and a desktop client build. On macOS Tauri uses [WKWebView](https://v2.tauri.app/concept/process-model/), so camera, audio, WebGL and MediaPipe need tests on that runtime; Chrome tests are insufficient.

Rust is suitable for native storage, asset-cache integrity, background jobs and simulation work that profiling identifies as expensive. [Tauri's SQL plugin](https://v2.tauri.app/plugin/sql/) supports a local SQLite store. No speedup is established merely by packaging the existing UI in a Rust host; measure startup, memory, frame time and input response against the existing app first. A Rust rewrite does not convert Unity's compiled Windows EXE/DLLs into a macOS game.

For sync, use immutable event IDs, an outbox, acknowledgements, ordered server revisions and transactionally deduplicated claims. Realtime can notify clients about [Postgres changes](https://supabase.com/docs/guides/realtime/postgres-changes), while authoritative reconciliation handles reconnects. Reading progress and settings can merge independently; XP, inventory, extraction and rank remain server-authoritative. Offline progress must be visibly pending until accepted.

Before syncing extraction across clients, address the existing extraction route's separate read/decrement/insert calls. Concurrent requests can race; this is a code-level risk, not a demonstrated live exploit. Move token consumption, eligibility, selection result and ownership insertion into one idempotent server transaction, with concurrency tests. Do not connect to or reuse Netmarble accounts/gameplay services.

Rust/Cargo were not found on the inspected PATH. Swift and xcodebuild commands are available, but a complete Mac build/signing toolchain was not verified. A distributed Mac release also needs [signing/notarization](https://v2.tauri.app/distribute/sign/macos/). No toolchain was installed and no Mac binary was produced in this research pass.

### Logo proposal

`assets/brand/arise-mark-proposal.svg` and `arise-app-icon-proposal.svg` provide an original gate/A monogram. `assets/brand/logo-review.html` shows the wordmark direction and Dock, launcher, navigation and favicon sizes. These are review assets, not a deployed identity change. They replace the generic lightning-symbol direction with a project-specific silhouette without extracting the official game's logo.

## Fitness-driven story pipeline: clarified product direction

The user clarified that fitness tests, prescribed plans and level progression are the controls. The hunter and shadows move and fight automatically in response to accepted exercise events. This is not a separate manual combat game. Plan completion resolves the designed encounter; measured performance/intensity may affect damage presentation and bounded XP/reward modifiers. Do not require unplanned extra exertion to finish a monster. Manual rep entry stays labelled self-reported, while camera-derived quality is used only when actually measured with appropriate confidence.

The proposed ingestion loop is an offline, resumable content-processing job. It is separate from the live workout loop. With an authorized corpus, it would inventory chapters/pages, preserve edition/order/hash metadata, tile tall images, OCR text, describe panels, retrieve recurring entities, produce concise cited chapter/arc summaries, and propose NPC/encounter data for review. It does not directly train the game or automatically turn extracted image features into animation rigs. Store game-balancing rules separately from story evidence.

Use a resource-bounded working window rather than deleting every tenth chapter. Start with 2–4 chapters and tune byte/pixel/token budgets from a pilot. Retain validated chapter facts, summaries, entity identities, provenance and checkpoints after scratch crops leave the window. Evict generated scratch only after durable commit and resolution of relevant review items; retain user originals and the only recoverable evidence copies. No fixed 200- or 2,000-chapter assumption is built into the design.

Comix was identified as the desired source. After the initial source clarification, the user reported permission from Comix panelers via Reddit for the proposed workflow. This is recorded as user-reported permission, not independently verified documentation. Proceed with a private pilot on that basis, retaining the permission/provenance note with its source manifest. Confirm the applicable source scope when adopting material for public distribution. No full-series download, OCR run, model-weight download, server job or raw-page deletion was started in this planning pass.

The reusable skill at `skills/build-2d-npc/SKILL.md` contains the asset workflow and optional fitness/story references. Its [model-selection reference](../skills/build-2d-npc/references/model-selection.md) records current OCR, VLM and embedding candidates with primary sources and a pilot protocol. PaddleOCR-VL-1.6 and PP-OCRv5 are OCR/layout candidates; Qwen3.5-9B is an economical visual-description baseline, with Qwen3.8-27B a larger candidate if capacity permits; SigLIP2 serves retrieval. These are not measured comic-specific winners. Begin with a small held-out, authorized sample before scaling to a full series.
