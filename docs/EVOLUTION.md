# Hunter evolution

This update focuses on a complete training loop and a repository that shows the product clearly.

## Experience

- New mission-control panel with a next action, daily progress and hunter-rank journey.
- Quest selection opens the matching exercise and its remaining target.
- Persistent local training sandbox with reset, usable without cloud credentials.
- Landing page explains the game and links directly to the demo.
- Responsive spacing, labelled controls, visible keyboard focus and reduced-motion support.
- Official Jinwoo, dungeon, Igris and Beru artwork replaces generic hero motifs and placeholder character icons.
- Shadow selection/summon preview, illustrated gate entry and a publisher-linked hunter archive.
- Manual input no longer implies camera-verified form; camera resources close when a session ends.

## Correctness

- API identity comes from a verified access token rather than a UUID.
- Quest reward processing moves into a transaction with replay protection.
- Rank display follows persisted rank; XP no longer silently bypasses trials.
- Local hunter state keeps profile and displayed stats aligned.
- Loadout refresh starts from persisted base attributes so item/shadow boosts do not compound.
- Workout count and XP persist once per deduplicated reward request.
- Missing cloud configuration no longer crashes the public landing page.
- Tailwind 4 uses its supported stylesheet entry; install and verification commands match package scripts.

## Delivery

Real screenshots replace incorrectly labelled sign-in screenshots. The README explains the shortest working path before cloud details. Unit and browser checks run separately, and CI validates changes. The launch video uses fictional demo data.

See [architecture](ARCHITECTURE.md) for the trust model and [setup](SETUP.md) for the database migration requirement. A successful mocked API test does not substitute for a live migration test.
