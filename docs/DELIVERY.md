# Hunter evolution delivery

The app has an account-free training sandbox, an illustrated awakening scene, next-mission dashboard, gate scene and Igris/Beru preview. Official artwork sources are recorded in `ASSETS.md`; the public resource inventory is in `reference/public-content-catalog.json`.

## Review

- Run `npm ci --ignore-scripts` and `npm run dev`, then open `/demo`.
- Complete a short manual workout, reload, and reset the demo.
- Open Shadows, switch Igris/Beru, preview a summon, then open Gates and enter training.
- Open `assets/readme/arise.mp4` for the 20-second showcase. The editable render source and intermediate captures are retained locally in ignored `brag-output/`.
- Read `VALIDATION.md` for actual check results and `SETUP.md` before upgrading a saved cloud hunter.

## Upgrade

The three November migrations introduce atomic quest progress, boss support, and XP/rank transactions. The generated combined SQL is for a fresh schema only. Existing projects must apply just the pending migrations. The updated API rejects UUID-only authentication headers and uses verified session access tokens.

Keep personal records, credentials, raw browser logs, copied reference bundles and temporary renders out of Git. The published media uses a fictional demo hunter.
