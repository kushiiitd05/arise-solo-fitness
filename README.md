# ARISE

**Give your workout a quest. Give every rep a purpose.**

A Solo Leveling inspired fitness RPG: choose a mission, log your training, earn XP, and build a hunter from E rank upward.

[Get started](#play-locally) · [Cloud setup](docs/SETUP.md) · [What changed](docs/EVOLUTION.md) · [Architecture](docs/ARCHITECTURE.md) · [Validation](docs/VALIDATION.md)

![ARISE illustrated awakening scene with Sung Jinwoo and a direct training demo](assets/readme/landing.png)

[Watch the 20-second gameplay showcase](assets/readme/arise.mp4)

## Train → earn → evolve

ARISE turns the next workout into a clear objective. Your hunter dashboard shows the mission to tackle, the progress you have already made, and the requirements for the next rank trial.

- **A mission you can act on.** Select a daily quest to open its matching workout and remaining target.
- **Visible progression.** XP, levels, stat points and rank trials have distinct roles. A higher level does not silently replace a completed rank trial.
- **A result you can follow.** Confirmed rewards fill the XP bar through each level, reveal earned stat points, and show daily-clear and trial milestones. Skip the animation, reduce motion, or mute the synthesized sound cues.
- **A hunter field archive.** Browse 57 official character portraits, the app's 17-shadow roster and eight training arcs tied to your saved progress.
- **Your training, your input.** Log reps manually or opt into the experimental camera counter. Manual reps are not labelled as camera-verified form.
- **A world beyond the workout.** Cloud play includes shadows, inventory, boss raids, arena simulations, guilds and chapter progression.

![Daily hunter mission with official Jinwoo artwork, rank requirements and quest progress](assets/readme/dashboard.png)

## Play locally

Use **Node.js 22 LTS** and npm.

```bash
git clone https://github.com/kushiiitd05/arise-solo-fitness.git
cd arise-solo-fitness
npm ci --ignore-scripts
npm run dev
```

Open **[localhost:3000/demo](http://localhost:3000/demo)**. No account, database or AI server is needed for the training sandbox. It uses the real dashboard, quest and workout components with a fictional hunter; progress stays in a separate browser storage key. **Reset demo** starts over.

For a saved cloud hunter, follow [the database and authentication setup](docs/SETUP.md), then open [localhost:3000](http://localhost:3000). The demo never grants a cloud session or calls the reward API.

![Workout mission interface with manual rep controls](assets/readme/workout.png)

![Igris shadow preview with a distinct character illustration and summon action](assets/readme/shadows.png)

![Searchable hunter archive with official character portraits](assets/readme/archive.png)

[See the saved level-up result](assets/readme/progression.png) · [Read the native-client research](docs/NATIVE_REA.md)

## Under the hood

| Layer | Implementation |
| --- | --- |
| App | Next.js 16 App Router · React 19 · TypeScript |
| Interface | Tailwind CSS 4 · Framer Motion · Lucide · Three.js |
| Cloud | Supabase Auth · PostgreSQL · row level security |
| Gameplay | Reducer for local state · server routes and transactional reward functions |
| Optional features | Ollama exercise guides · MediaPipe pose counter |
| Checks | Vitest · Playwright desktop/mobile flows · TypeScript · GitHub Actions |

Cloud routes resolve identity from a **verified Supabase access token**. Quest progress and reward claims use database transactions so a repeated completion request cannot award the same quest again. See [architecture and trust boundaries](docs/ARCHITECTURE.md).

## Development

```bash
npm run typecheck
npm test
npm run build
npm run test:e2e
```

Playwright uses a local server automatically. Install its Chromium runtime if this is your first Playwright project: `npx playwright install chromium`.

The older cloud integration suite is opt-in and needs your own test account. It is separate from the account-free desktop/mobile checks. See [setup](docs/SETUP.md#verification).

## Project status

ARISE is a development prototype. The local sandbox can be explored without infrastructure; cloud features require the checked-in migrations and a configured Supabase project. Workout counts and trial results are self-reported, so competitive scores are not cheat-resistant. The pose counter is experimental.

This is an unofficial fan project inspired by Solo Leveling. Character names and references belong to their respective owners. No affiliation is claimed.

## Visual references

The illustrated interface uses official character and dungeon promotional artwork, with original fitness UI and motion. See [asset credits](docs/ASSETS.md), [public-site inspection notes](docs/REFERENCE_MAP.md), and [downloaded native-client research](docs/NATIVE_REA.md). Image rights remain with their publishers; this is an unofficial fan project.
