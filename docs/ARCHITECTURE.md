# How ARISE works

## The training loop

The dashboard selects an unfinished quest and opens a matching workout. A player chooses a repetition target, starts the session, and records repetitions. Completion shows the reward and returns to the updated hunter status.

`MissionControl` explains the next step. `WorkoutEngine` owns the active session and camera lifetime. `gameReducer` tracks local UI state. Cloud services reconcile the hunter with server results; local previews use the same interface with explicit `demoMode` and fictional data.

## Local sandbox

`/demo` has its own `arise_training_demo_v1` browser-storage key and a `local-user` identity. That identity is never accepted as API authentication. Cloud-only panels explain that sign-in is required. Reset restores the fictional fixture. Blocked browser storage falls back to in-memory play.

## Cloud boundary

1. Supabase Auth issues a session access token.
2. The client sends `Authorization: Bearer <access_token>`.
3. `api-auth.ts` verifies the token with Supabase and derives the authenticated user ID.
4. Server routes validate the request and call service-role database functions.
5. Reward functions lock relevant rows and update progress, XP and stat points together.

A caller-supplied user UUID is not an authentication token. Service-role credentials stay on the server. Database functions that grant rewards are restricted to the service role.

Rank is persisted separately from level. Earning enough XP makes the next trial available; XP alone must not promote the hunter. Replayed quest/boss claims return an already-claimed outcome without granting another reward.

## What remains trusted

The app accepts manual training input. It does not independently prove that a workout, boss attack or rank trial happened. Existing profile/stat update policies and client-reported workout results are not a hardened competitive economy. Do not describe arena opponents as live matched players: their performance is simulated.

A production release needs a server-owned workout/session ledger, rate limits and a narrower database write surface, followed by authenticated integration tests against an isolated staging project. The camera counter is an optional input aid, not a medical or anti-cheat verification system.
