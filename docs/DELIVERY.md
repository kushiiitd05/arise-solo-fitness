# Hunter evolution delivery

The app has an account-free training sandbox, an illustrated awakening scene, next-mission dashboard, gate scene and Igris/Beru preview. Official artwork sources are recorded in `ASSETS.md`; the public resource inventory is in `reference/public-content-catalog.json`.

The progression update adds a saved XP/level-up sequence with synthesized cues, persistent mute, skip and reduced-motion paths. Archive navigation works on desktop and phone: 57 official character entries, all 17 app shadows and eight original fitness arcs. Static native-client findings and measured boot UI clips are documented in `NATIVE_REA.md`; extracted game code and bundles remain outside the repository.

## Review

- Run `npm ci --ignore-scripts` and `npm run dev`, then open `/demo`.
- Complete a short manual workout, reload, and reset the demo.
- Open Shadows, switch Igris/Beru, preview a summon, then open Gates and enter training.
- Open Archive; search characters, switch to Shadows and Training story, then start training from the next objective.
- Inspect the saved result after a level crossing. Skipping or closing the presentation does not grant another reward. The sound switch persists across reloads.
- Open `assets/readme/arise.mp4` for the 20-second showcase. Editable render sources and intermediate captures are retained locally in ignored `brag-output*/` directories.
- Read `VALIDATION.md` for actual check results and `SETUP.md` before upgrading a saved cloud hunter.

## Upgrade

The three November migrations introduce atomic quest progress, boss support, and XP/rank transactions. The generated combined SQL is for a fresh schema only. Existing projects must apply just the pending migrations. The updated API rejects UUID-only authentication headers and uses verified session access tokens.

Keep personal records, credentials, raw browser logs, copied reference bundles and temporary renders out of Git. The published media uses a fictional demo hunter.
