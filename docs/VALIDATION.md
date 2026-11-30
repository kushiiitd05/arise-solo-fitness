# Delivery checks

Verified on 1 December 2026. CI pins Ubuntu 24.04 because Playwright 1.58 does not support the newer Ubuntu 26.04 runner image.

| Check | Result |
| --- | --- |
| TypeScript | Passed |
| Vitest | 156 tests passed across 22 files |
| Database regression | All 14 migrations + 17 shadow seed records applied to isolated PGlite; 22 assertions passed |
| Browser | 10 desktop/phone checks passed on the final production build using installed Chrome |
| Next.js production build | Passed without cloud credentials |
| Dependency audit | Zero reported vulnerabilities in full and production npm audits after compatible patches |
| README audit | Image paths and SVG checks passed |
| Launch video | 20.000s, 1920×1080, 30fps, 600 frames; H264/AAC, peak audio −2.6dBFS |

The browser checks cover landing/demo entry, mobile width, manual workout completion, quest progress, persistence/reset, dialog focus/Escape, Igris/Beru selection, summon preview and gate-to-workout entry. No live Supabase account is needed for those checks.

The database tests execute the actual migrations in an ephemeral PostgreSQL-compatible WASM database. Supabase's hosted auth roles/schema and UUID extension are stubbed. Assertions cover quest reward replay, monotone progress, XP level-ups/stat points, workout count persistence and retry deduplication, rank gates/cooldowns, boss claims and restricted reward-function permissions. They do not verify deployment to a live Supabase project.

`npm run lint` remains failing: 95 errors and 84 warnings at this snapshot, primarily existing explicit-any types, React hook rules and unescaped JSX copy. Source lint rules were not disabled to obtain a passing result; lint is not a passing delivery gate. The runtime/type/test checks above should not be mistaken for a clean lint result.

Manual training, raid damage and trial outcomes remain self-reported. Existing direct-write table policies are described in `ARCHITECTURE.md`; this prototype is not a hardened competitive economy. Apply the three new migration files before using the updated cloud reward routes. No live database was modified during this work.
