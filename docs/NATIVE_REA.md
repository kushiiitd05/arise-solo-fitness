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
