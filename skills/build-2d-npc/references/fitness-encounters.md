# Fitness drives automatic combat

## Product contract

Exercise/test-plan progress is the player's input. The hunter and shadows automatically approach, attack, react and finish encounters from accepted fitness events. Ordinary play does not require separate attack, dodge or combat movement controls. A manual rep-entry control is a self-reported fitness input, not camera verification.

Do not replace this with a clicker, autoplay timer or keyboard-combat game. A presentation idle loop may continue, but encounter progress requires an accepted fitness event or an already-authorized simulation transition. Paused/rest periods must not create extra damage or punishment merely because time passed.

## Event and state separation

Use a stable event ID before a fitness event enters the pipeline. Useful fields include session/plan/step IDs, exercise type, timestamp, accepted reps or active duration, target progress, verification mode and available measurement confidence. Validate bounds and ordering using the existing workout contracts.

Separate:

1. Fitness observation: manual or sensor data, with uncertainty.
2. Accepted performance event: normalized and deduplicated.
3. Encounter update: damage, guard/stagger meter, support skill and phase transition.
4. Presentation: movement, animation, sound and VFX.
5. Confirmed progression: saved XP, loot, rank eligibility, extraction and chapter unlocks.

An animation completing is not a second performance event. Client replay and reconnect must not repeat damage or reward claims.

## Intensity and scoring

Inspect the existing XP/scoring code before proposing another formula. Intensity must reflect measurements actually available. Plan completion, exercise difficulty, active duration and self-reported effort can be inputs. Camera form/range/tempo may be used only when the model measures them with suitable confidence. Do not label inferred form, manual reps or missing data as verified performance.

When a new formula is needed, propose bounded configurable factors such as:

`damage = accepted_work_units × exercise_weight × bounded_effort_modifier`

`session_xp = bounded_base_xp × bounded_performance_modifier + eligible_milestone_bonus`

These describe game balancing, not a physiological or clinical assessment. Do not invent final weights before a pilot or alter an established economy without a migration/compatibility plan. Avoid rewarding unsafe speed, extreme exertion or defeating a boss by exercising past a planned stop. Keep rest and accessibility adaptations first-class inputs.

Evaluate the properties that matter: zero accepted work gives zero new work damage; duplicate IDs change nothing; accepted work cannot lower saved progress; clipping bounds extreme inputs; low-confidence data has an explicit fallback; changing visual frame rate cannot change XP.

## Automatic encounter example

- During a prescribed set, accepted repetitions feed a bounded combat meter.
- A meter threshold triggers a hunter animation or a shadow support action automatically.
- A prescribed recovery/rest step can show guard/recovery; it need not cause player damage.
- The next plan step changes the visual combat phase without asking the player to switch to combat controls.
- The final accepted event resolves the monster's outcome. Rewards arrive from the saved transaction.

A boss telegraph can communicate a change in the training plan. Do not require the player to watch a screen, time a dodge or perform an unplanned movement while exercising.

Calibrate the encounter to its prescribed plan so completing that plan resolves the encounter without demanding extra exercise. One design is a monotone damage budget from normalized plan completion, with bounded performance-based changes to its trajectory and a guaranteed final endpoint. Require zero budget at zero completion and the full planned budget at valid completion. Do not let rest or a falling intensity estimate heal the monster or remove earned progress. Any numerical curve is a balancing proposal until tested; preserve existing scoring rules where applicable.

## Defeat, extraction and reading rewards

Server-side transactions own eligibility and inventory. Consume extraction tokens and insert ownership atomically; store the result against the request/event ID so retries return the same outcome. Not every defeated source-story entity must be recruitable: keep source eligibility and app balancing explicit.

A chapter unlock advances a configured content sequence once per eligible milestone. Store the earned chapter key independently of its URL. Replacing a provider link or edition must not reset progress. Opening a link is not proof of reading; external-tab position is unavailable without an explicit supported integration.

For web/Mac synchronization, retain pending event IDs, acknowledgements and authoritative revisions. Offline claims remain visibly pending until accepted. Presentation may replay locally while rewards remain unchanged. Do not mix an account-free sandbox identity with a cloud account.

## Minimum meaningful checks

Cover burst/duplicate reps, pause/resume, two concurrent claims, reconnect after a committed-but-unacknowledged request, invalid intensity data, a final-event level crossing and replay/skipping the result. Verify animation changes independently of XP/loot. State clearly whether cloud tests are mocked or use an isolated/hosted database.
