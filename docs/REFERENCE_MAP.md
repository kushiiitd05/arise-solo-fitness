# Official-site inspection

Inspection date: 1 December 2026. Method: leanREA website workflow, fresh Chrome profile through Playwright, public HTML/DOM, anonymous network responses and targeted slices of the shipped JavaScript. No game-account sign-in was used.

Subsequent downloaded-client inspection is documented separately in [Native client inspection](NATIVE_REA.md), including package hashes, Unity catalogue evidence and the limits of static findings.

## Observed

- `/en/game` presents Story, Characters and Features entries. Selecting Story navigates to `/en/story`.
- Character composition is layered: `novel-bg` foreground portrait, `novel-dim-bg` silhouette and `novel-text-bg` title layer. The dossier names identify the associated character.
- The shipped web bundles use Vue component markup and Swiper configuration. One inspected gallery sets transition `speed:800` and uses `slideToClickedSlide` plus centered slides. This is reference behavior, not code copied into this app.
- The visible art is served from Netmarble's `sgimage.netmarble.com` CDN. Local selected derivatives are catalogued in `public/art/sources.json`.
- The anonymous page fetches localization JSON at `/mobile/game/sololv/brand/locales/…/en.json`, CMS content under `https://cms-api.netmarble.com/api/content/234`, and forum articles under `/api/forumservice/api/game/sololv/official/forum/slv_en/article/list`.
- The KARMA character gallery labels Igris and Beru and uses separate `char__image`, `char__card`, and normal/hover thumbnail layers.

## Inferred and unknown

These endpoints support the public promotional website. They are not evidence of the native game's combat, inventory, matchmaking or account API. Native gameplay services and their authorization contracts were not inspected. The CMS request succeeds with the public `categorySeqStr` and `languageCd=en` parameters sent by the page. A bare request without these parameters returns an error object. The response has `resultCode`, `resultMessage`, `resultData` and `success`; categories contain `resultList` arrays. A metadata-only inventory is saved in `docs/reference/public-content-catalog.json`.

## What was adapted

The fitness app uses a layered illustrated landing scene, character-led mission composition, a short silhouette reveal for shadow preview, a gate-scene entrance, and action-driven rep/result animations. These use the existing React/Framer stack. No remote promotional API is required for the local game to work.

Temporary source bundles, raw page captures and network responses stay outside the published source. The repository contains the selected artwork, source attributions and original application code.
