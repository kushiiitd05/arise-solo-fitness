# Run ARISE

## Training sandbox

Use Node.js 22 LTS. Run `npm ci --ignore-scripts` and `npm run dev`, then visit `/demo`. No credentials are required. The sandbox uses fictional sample data and saves only in your browser.

## Saved cloud hunters

Create your own Supabase project. Copy `.env.example` to `.env.local` and fill in the project's public URL, public anon key and **server-only** service-role key. Never give the service-role key a `NEXT_PUBLIC_` prefix.

### Database

The files in `supabase/migrations/` are the authoritative schema history. Apply them in filename order to a fresh Supabase project, followed by `supabase/seed-shadows.sql`. The generated `supabase/APPLY_IN_SUPABASE_SQL_EDITOR.sql` combines that exact sequence for a **fresh database**. Do not run the full bootstrap against an existing project: its initial enum/table declarations are not idempotent.

For an existing March schema, apply only the new November migration files in order. They add transactional quest processing and boss/reward support. Back up an existing project first and verify on staging. This update does not apply changes to a live database automatically. To upgrade a project that already has player data to the `20261202` migrations, follow [the database upgrade guide](DEPLOY_DATABASE.md).

The checked-in schema uses Supabase Auth's `auth` schema and roles; it is not a standalone generic PostgreSQL database script.

### Authentication

Username/password authentication maps usernames to internal email identifiers. For this prototype's username-only flow, Supabase email confirmation must be disabled in your development project's email-provider settings. Google sign-in is optional and requires configuring that provider and its redirect URLs in Supabase.

The app authenticates cloud API calls using the session's **access token**, not the user's UUID. Reopen the app/sign in again after upgrading from the old UUID-header implementation.

### Optional AI and camera

Ollama is optional. Static exercise guidance works without a local model. The browser's experimental pose counter needs camera permission and fetches MediaPipe model assets. It closes the camera when the workout is closed or completed. Manual rep logging works without a camera.

The `/demo` path skips cloud, camera and AI requests entirely; only opening the reward log or reader asks your own server for [private reading links](DEPLOY_DATABASE.md#private-reading-links-local-only). It is the best route for trying the UI or capturing screenshots without user data.

## Verification

```bash
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

The normal browser suite tests the local sandbox at desktop and phone sizes. It starts a development server on port3001 if no server is running. To use a separately started server set `PLAYWRIGHT_BASE_URL`.

The legacy authenticated suite is opt-in:

```bash
ARISE_E2E_USERNAME=your-test-hunter ARISE_E2E_PASSWORD=your-test-password npm run test:e2e:integration
```

Use a disposable staging account; these tests can change its game progress. Unit tests mock network/database responses and do not prove that migrations have been applied. `npm run lint` currently also reports inherited style/React-hook debt; see `docs/VALIDATION.md` for the actual delivery checks.
